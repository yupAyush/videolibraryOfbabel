package main

import (
	"net/http/httptest"
	"testing"
)

func TestLibrary(t *testing.T) {
	h := handler()
	for _, tc := range []struct {
		path   string
		status int
	}{{"/", 200}, {"/style.css", 200}, {"/app.js", 200}, {"/decoder.js", 200}, {"/healthz", 204}, {"/frames", 404}, {"/go.mod", 404}} {
		r := httptest.NewRecorder()
		h.ServeHTTP(r, httptest.NewRequest("GET", tc.path, nil))
		if r.Code != tc.status || r.Header().Get("Content-Security-Policy") == "" {
			t.Fatal(tc.path, r.Code)
		}
	}
}
