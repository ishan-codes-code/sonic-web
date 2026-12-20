import assert from "node:assert/strict";
import test from "node:test";
import {
  choosePreviewSource,
  isValidItunesId,
  isValidYoutubeId,
  rewriteArtworkUrl,
  safeImage,
} from "./preview.ts";

test("validates YouTube ids", () => {
  assert.equal(isValidYoutubeId("dQw4w9WgXcQ"), true);
  assert.equal(isValidYoutubeId("short"), false);
  assert.equal(isValidYoutubeId("contains!bad!!"), false);
});

test("validates iTunes ids", () => {
  assert.equal(isValidItunesId("123456789"), true);
  assert.equal(isValidItunesId("1234567890123456"), false);
  assert.equal(isValidItunesId("123abc"), false);
});

test("rewrites artwork size", () => {
  assert.equal(
    rewriteArtworkUrl("https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg"),
    "https://is1-ssl.mzstatic.com/image/thumb/600x600bb.jpg",
  );
});

test("allowlists safe image hosts", () => {
  assert.equal(safeImage("https://is1-ssl.mzstatic.com/a.jpg"), "https://is1-ssl.mzstatic.com/a.jpg");
  assert.equal(safeImage("https://i.ytimg.com/a.jpg"), "https://i.ytimg.com/a.jpg");
  assert.equal(safeImage("http://i.ytimg.com/a.jpg"), undefined);
  assert.equal(safeImage("https://example.com/a.jpg"), undefined);
  assert.equal(safeImage("https://user@i.ytimg.com/a.jpg"), undefined);
});

test("falls back from iTunes to oEmbed for YouTube sources", () => {
  assert.equal(choosePreviewSource("ytm", "dQw4w9WgXcQ", "1440870918"), "itunes");
  assert.equal(choosePreviewSource("ytm", "dQw4w9WgXcQ", "1440870918", false), "oembed");
  assert.equal(choosePreviewSource("ytm", "dQw4w9WgXcQ", undefined), "oembed");
  assert.equal(choosePreviewSource("ytm", "invalid", "1440870918", false), "generic");
});
