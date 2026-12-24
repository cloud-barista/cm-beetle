package similarity

import (
	"math"
	"reflect"
	"testing"
)

func almostEqual(a, b, tol float64) bool {
	return math.Abs(a-b) <= tol
}

func TestLookupMapsAndReLU(t *testing.T) {
	if got, ok := LookupArch("x86_64"); !ok || got != "amd64" {
		t.Fatalf("LookupArch(x86_64) = (%q, %v), want (amd64, true)", got, ok)
	}
	if got, ok := LookupArch("unknown"); ok || got != "" {
		t.Fatalf("LookupArch(unknown) = (%q, %v), want (\"\", false)", got, ok)
	}
	if got, ok := LookupArchBit("64bit"); !ok || got != "64" {
		t.Fatalf("LookupArchBit(64bit) = (%q, %v), want (64, true)", got, ok)
	}
	if got, ok := LookupArchBit("128bit"); ok || got != "" {
		t.Fatalf("LookupArchBit(128bit) = (%q, %v), want (\"\", false)", got, ok)
	}

	if got := ReLUWithThreshold(0.5, 0.5); got != 0.0 {
		t.Fatalf("ReLUWithThreshold(0.5, 0.5) = %v, want 0.0", got)
	}
	if got := ReLUWithThreshold(0.75, 0.5); got != 0.75 {
		t.Fatalf("ReLUWithThreshold(0.75, 0.5) = %v, want 0.75", got)
	}
}

func TestSplitText(t *testing.T) {
	got := SplitText("Ubuntu-22.04+LTS..x86_64", []string{"-", ".", "+"})
	want := []string{"ubuntu", "22", "04", "lts", "x86_64"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("SplitText() = %v, want %v", got, want)
	}

	gotDefault := SplitText("  Alpha   Beta ", nil)
	wantDefault := []string{"alpha", "beta"}
	if !reflect.DeepEqual(gotDefault, wantDefault) {
		t.Fatalf("SplitText(nil delimiters) = %v, want %v", gotDefault, wantDefault)
	}
}

func TestSequenceAndLevenshtein(t *testing.T) {
	if got := NormalizedSequenceMatcher("ubuntu", "ubuntu"); !almostEqual(got, 1.0, 1e-9) {
		t.Fatalf("NormalizedSequenceMatcher identical = %v, want 1.0", got)
	}
	if got := NormalizedSequenceMatcher("abc", "def"); got != 0.0 {
		t.Fatalf("NormalizedSequenceMatcher disjoint = %v, want 0.0", got)
	}
	if got := NormalizedSequenceMatcher("abcdef", "zzcdex"); !almostEqual(got, 0.5, 1e-9) {
		t.Fatalf("NormalizedSequenceMatcher partial = %v, want 0.5", got)
	}

	if got := LevenshteinDistance("", "abc"); got != 3 {
		t.Fatalf("LevenshteinDistance(\"\", abc) = %d, want 3", got)
	}
	if got := LevenshteinDistance("abc", ""); got != 3 {
		t.Fatalf("LevenshteinDistance(abc, \"\") = %d, want 3", got)
	}
	if got := LevenshteinDistance("kitten", "sitting"); got != 3 {
		t.Fatalf("LevenshteinDistance(kitten, sitting) = %d, want 3", got)
	}

	if got := NormalizedLevenshteinDistance("", ""); got != 1.0 {
		t.Fatalf("NormalizedLevenshteinDistance empty = %v, want 1.0", got)
	}
	if got := NormalizedLevenshteinDistance("abc", "abc"); got != 1.0 {
		t.Fatalf("NormalizedLevenshteinDistance identical = %v, want 1.0", got)
	}
	if got := NormalizedLevenshteinDistance("kitten", "sitting"); !almostEqual(got, 4.0/7.0, 1e-9) {
		t.Fatalf("NormalizedLevenshteinDistance(kitten, sitting) = %v, want %v", got, 4.0/7.0)
	}
}

func TestJaccardSimilarity(t *testing.T) {
	a := JaccardSimilarity("ubuntu 22.04 lts", " ", "lts ubuntu 22.04", " ")
	if !almostEqual(a, 1.0, 1e-9) {
		t.Fatalf("JaccardSimilarity order-invariant = %v, want 1.0", a)
	}

	b := JaccardSimilarity("foo-bar", "-", "baz-qux", "-")
	if b != 0.0 {
		t.Fatalf("JaccardSimilarity disjoint = %v, want 0.0", b)
	}

	c := JaccardSimilarity("Ubuntu 22.04", "", "ubuntu 20.04", "")
	if !almostEqual(c, 1.0/3.0, 1e-9) {
		t.Fatalf("JaccardSimilarity empty delimiter = %v, want %v", c, 1.0/3.0)
	}
}

func TestCalcResourceSimilarity(t *testing.T) {
	// Architecture alias matches in both directions via archDict.
	if got := CalcResourceSimilarity("x86_64", []string{" "}, "amd64", []string{" "}); !almostEqual(got, 1.0, 1e-9) {
		t.Fatalf("CalcResourceSimilarity(x86_64, amd64) = %v, want 1.0", got)
	}
	if got := CalcResourceSimilarity("amd64", []string{" "}, "x86_64", []string{" "}); !almostEqual(got, 1.0, 1e-9) {
		t.Fatalf("CalcResourceSimilarity(amd64, x86_64) = %v, want 1.0", got)
	}

	// Disjoint words fall below ReLU threshold (0.5).
	if got := CalcResourceSimilarity("alpha beta", []string{" "}, "gamma delta", []string{" "}); got != 0.0 {
		t.Fatalf("CalcResourceSimilarity disjoint = %v, want 0.0", got)
	}

	// Mixed exact + unmatched words average out to 0.5.
	got := CalcResourceSimilarity("ubuntu x86_64", []string{" "}, "ubuntu amd64", []string{" "})
	if !almostEqual(got, 1.0, 1e-9) {
		t.Fatalf("CalcResourceSimilarity mixed = %v, want 1.0", got)
	}
	gotHalf := CalcResourceSimilarity("ubuntu zzzzzz", []string{" "}, "ubuntu aaaaaa", []string{" "})
	if !almostEqual(gotHalf, 0.5, 1e-9) {
		t.Fatalf("CalcResourceSimilarity half = %v, want 0.5", gotHalf)
	}
}
