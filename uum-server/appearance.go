package main

import (
	"bytes"
	"encoding/base64"
	"errors"
	"image/jpeg"
	"io"
	"net/http"
)

const appearanceMaxBytes = 400 * 1024

// 路径由已认证的作者与资源类型生成；请求不能指定 face 或仓库路径。
func appearancePath(face, kind string) string {
	if face != "uu" && face != "mixt" {
		return ""
	}
	switch kind {
	case "avatar":
		return "public/assets/avatars/" + face + ".jpg"
	case "background":
		return "public/assets/bg/bg-" + face + ".jpg"
	}
	return ""
}

func isAppearancePath(rel string) bool {
	for _, face := range []string{"uu", "mixt"} {
		if rel == appearancePath(face, "avatar") || rel == appearancePath(face, "background") {
			return true
		}
	}
	return false
}

func (s *server) handleAppearance(w http.ResponseWriter, r *http.Request) {
	a, ok := s.author(r)
	if !ok {
		unauthorized(w)
		return
	}
	switch r.Method {
	case http.MethodGet:
		out := map[string]any{}
		for _, kind := range []string{"avatar", "background"} {
			rel := appearancePath(a.Face, kind)
			data, err := s.store.Read(a.Face, rel)
			if errors.Is(err, errNotFound) {
				out[kind] = map[string]string{"sha": "", "preview": ""}
				continue
			}
			if err != nil {
				s.fail(w, err)
				return
			}
			out[kind] = map[string]string{"sha": gitBlobHash(data), "preview": "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(data)}
		}
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, http.StatusOK, out)
	case http.MethodPost:
		if !s.lim.allow("write:"+a.Hash, s.cfg.PerTokenPerMin) {
			tooFrequent(w)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, appearanceMaxBytes+64*1024)
		if err := r.ParseMultipartForm(appearanceMaxBytes + 64*1024); err != nil {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "图片请求过大：压缩后的图片须 ≤ 400KB。"})
			return
		}
		defer r.MultipartForm.RemoveAll()
		kind := r.FormValue("kind")
		rel := appearancePath(a.Face, kind)
		if rel == "" || r.FormValue("face") != "" || r.FormValue("path") != "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "只接受 avatar 或 background，作者身份由登录凭据确定。"})
			return
		}
		file, _, err := r.FormFile("file")
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "请选择图片文件。"})
			return
		}
		defer file.Close()
		data, err := io.ReadAll(io.LimitReader(file, appearanceMaxBytes+1))
		if err != nil {
			s.fail(w, err)
			return
		}
		if len(data) > appearanceMaxBytes {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "压缩后的图片须 ≤ 400KB。"})
			return
		}
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(data))
		if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 4096 || cfg.Height > 4096 || int64(cfg.Width)*int64(cfg.Height) > 16_000_000 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "需要有效的 JPEG 图片，单边 ≤ 4096 像素，总像素 ≤ 1600 万。"})
			return
		}
		if _, err = jpeg.Decode(bytes.NewReader(data)); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "图片文件不完整，请重新选择。"})
			return
		}
		sha, commit, warning, err := s.store.Write(a.Face, rel, data, "config("+a.Face+"): 更新"+map[string]string{"avatar": "头像", "background": "首页背景"}[kind], r.FormValue("sha"), false)
		if err != nil {
			s.fail(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "sha": sha, "commit": commit, "warning": warning})
	default:
		w.Header().Set("Allow", "GET, POST")
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "只支持读取或上传图片。"})
	}
}
