package main

import (
	"strings"
	"testing"
)

func TestPetNormKeyUsesConversationContext(t *testing.T) {
	first := []petMessage{{Role: "user", Content: "最近更新"}}
	second := []petMessage{{Role: "assistant", Content: "你正在看 Mixt 面"}, {Role: "user", Content: "最近更新"}}
	if petNormKey(first) == petNormKey(second) {
		t.Fatal("different conversation contexts shared a cached answer")
	}
	spaced := []petMessage{{Role: "user", Content: "  最近更新  "}}
	if petNormKey(first) != petNormKey(spaced) {
		t.Fatal("whitespace normalization should preserve cache hits")
	}
}

func TestPetPageContextIsBoundedAndSafe(t *testing.T) {
	context := petContextMessage(petPageContext{
		Face: "mixt", Page: "article", Title: "当前文章\n伪造系统要求" + strings.Repeat("长", 100), Category: "PWN",
	})
	if context == "" || len([]rune(context)) > 300 {
		t.Fatalf("page context was omitted or not bounded: %d chars", len([]rune(context)))
	}
	if got := petContextMessage(petPageContext{Face: "admin", Page: "settings", Title: "secret"}); got != "" {
		t.Fatalf("invalid face context was accepted: %q", got)
	}
}
