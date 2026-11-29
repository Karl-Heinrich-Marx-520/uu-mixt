package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func appearanceServer() *server {
	sum := sha256.Sum256([]byte("test-mixt"))
	return &server{cfg: &Config{Tokens: []Author{{Face: "mixt", Hash: hex.EncodeToString(sum[:])}}, MaxTextKB: 200, MaxImageMB: 2}, store: NewMockStore(), lim: &rateLimiter{}}
}

func testJPEG() []byte {
	img := image.NewRGBA(image.Rect(0, 0, 24, 16))
	for y := 0; y < 16; y++ {
		for x := 0; x < 24; x++ {
			img.Set(x, y, color.RGBA{uint8(x * 10), uint8(y * 10), 80, 255})
		}
	}
	var out bytes.Buffer
	_ = jpeg.Encode(&out, img, nil)
	return out.Bytes()
}

func appearanceRequest(s *server, kind, sha string, data []byte, extra map[string]string) *httptest.ResponseRecorder {
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	_ = form.WriteField("kind", kind)
	_ = form.WriteField("sha", sha)
	for key, value := range extra {
		_ = form.WriteField(key, value)
	}
	part, _ := form.CreateFormFile("file", "photo.jpg")
	_, _ = part.Write(data)
	_ = form.Close()
	req := httptest.NewRequest(http.MethodPost, "/api/appearance", &body)
	req.Header.Set("Authorization", "Bearer test-mixt")
	req.Header.Set("Content-Type", form.FormDataContentType())
	out := httptest.NewRecorder()
	s.handleAppearance(out, req)
	return out
}

func TestAppearanceOwnAssetAndConflict(t *testing.T) {
	s := appearanceServer()
	data := testJPEG()
	for _, kind := range []string{"avatar", "background"} {
		out := appearanceRequest(s, kind, "", data, nil)
		if out.Code != 200 {
			t.Fatal(out.Code, out.Body.String())
		}
		rel := appearancePath("mixt", kind)
		got, err := s.store.Read("mixt", rel)
		if err != nil || !bytes.Equal(got, data) {
			t.Fatal("saved asset differs", err)
		}
		if _, err = s.store.Read("uu", rel); err != errForbidden {
			t.Fatal("other face can read", err)
		}
		out = appearanceRequest(s, kind, "stale", data, nil)
		if out.Code != 409 {
			t.Fatal("stale write allowed", out.Code)
		}
		out = appearanceRequest(s, kind, gitBlobHash(data), data, nil)
		if out.Code != 200 {
			t.Fatal("correct sha rejected", out.Code)
		}
	}
	req := httptest.NewRequest("GET", "/api/appearance", nil)
	req.Header.Set("Authorization", "Bearer test-mixt")
	out := httptest.NewRecorder()
	s.handleAppearance(out, req)
	var value map[string]map[string]string
	if err := json.Unmarshal(out.Body.Bytes(), &value); err != nil {
		t.Fatal(err)
	}
	if value["avatar"]["sha"] != gitBlobHash(data) || !strings.HasPrefix(value["background"]["preview"], "data:image/jpeg;base64,") {
		t.Fatal("preview missing")
	}
	if out.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("private preview cached")
	}
}

func TestAppearanceRejectsInvalidOrCrossFaceWrites(t *testing.T) {
	s := appearanceServer()
	for _, tc := range []struct {
		kind   string
		data   []byte
		extra  map[string]string
		status int
	}{
		{"avatar", testJPEG(), map[string]string{"face": "uu"}, 400},
		{"avatar", testJPEG(), map[string]string{"path": "public/assets/avatars/uu.jpg"}, 400},
		{"entry", testJPEG(), nil, 400},
		{"avatar", []byte("fake JPEG"), nil, 400},
		{"background", append(testJPEG(), make([]byte, appearanceMaxBytes)...), nil, 413},
	} {
		out := appearanceRequest(s, tc.kind, "", tc.data, tc.extra)
		if out.Code != tc.status {
			t.Fatal(tc.kind, out.Code, out.Body.String())
		}
	}
	for _, method := range []string{"GET", "POST"} {
		out := httptest.NewRecorder()
		s.handleAppearance(out, httptest.NewRequest(method, "/api/appearance", nil))
		if out.Code != 401 {
			t.Fatal("anonymous allowed", method, out.Code)
		}
	}
	for _, rel := range []string{"public/assets/avatars/uu.jpg", "public/assets/bg/bg-uu.jpg", "public/assets/bg/bg-entry.jpg", "public/assets/avatars/mixt.jpg/../uu.jpg"} {
		if _, err := validateFile("mixt", rel); err == nil {
			t.Fatal("cross-face path allowed", rel)
		}
	}
}

func TestAppearanceCannotBypassViaGenericWriteOrDelete(t *testing.T) {
	s := appearanceServer()
	req := httptest.NewRequest("POST", "/api/write", strings.NewReader(`{"path":"public/assets/avatars/mixt.jpg","content":"bad"}`))
	req.Header.Set("Authorization", "Bearer test-mixt")
	req.Header.Set("Content-Type", "application/json")
	out := httptest.NewRecorder()
	s.handleWrite(out, req)
	if out.Code != 403 {
		t.Fatal("generic write bypass", out.Code)
	}
	req = httptest.NewRequest("DELETE", "/api/file?path=public/assets/avatars/mixt.jpg", nil)
	req.Header.Set("Authorization", "Bearer test-mixt")
	out = httptest.NewRecorder()
	s.handleDelete(out, req)
	if out.Code != 403 {
		t.Fatal("generic delete bypass", out.Code)
	}
}
