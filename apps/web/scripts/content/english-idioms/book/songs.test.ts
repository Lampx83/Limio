import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadLessonSongs, songIdioms, type Song } from "./songs";

describe("loadLessonSongs", () => {
  const song: Song = { title: "Money and Friends", about: "The song of Lesson 3.", verses: [{ label: "Verse 1", lines: ["Please let me {foot the bill|3.1},"] }, { label: "Chorus", lines: [] }] };
  const file = () => {
    const path = join(mkdtempSync(join(tmpdir(), "songs-")), "songs.json");
    writeFileSync(path, JSON.stringify({ volume: 2, lessons: { "3": song } }));
    return path;
  };

  it("adds the lesson songs of a volume, keyed by lesson number", () => {
    const target: Record<number, Record<number, Song>> = { 1: { 1: song } };
    loadLessonSongs(file(), target);
    expect(Object.keys(target)).toEqual(["1", "2"]);
    expect(target[2]![3]!.title).toBe("Money and Friends");
    expect(songIdioms(target[2]![3]!)).toEqual([["foot the bill", 3, 1]]);
  });

  it("does nothing without a path, and keeps the Book 1 songs", () => {
    const target: Record<number, Record<number, Song>> = { 1: { 1: song } };
    loadLessonSongs(undefined, target);
    expect(target).toEqual({ 1: { 1: song } });
  });
});
