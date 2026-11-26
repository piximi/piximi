import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { isProjectArchive, loadProject } from "./loadProject";

const file = (name: string, type = "") => new File([], name, { type });

describe("isProjectArchive", () => {
  it.each([
    ["a .piximi file", file("project.piximi")],
    [
      "a .zip with the standard MIME type",
      file("project.zip", "application/zip"),
    ],
    // What Windows browsers commonly report for .zip.
    [
      "a .zip with the Windows MIME type",
      file("project.zip", "application/x-zip-compressed"),
    ],
    ["a .zip with no MIME type", file("project.zip")],
    ["an uppercase extension", file("PROJECT.ZIP")],
    [
      "a renamed archive with a zip MIME type",
      file("project", "application/zip"),
    ],
  ])("accepts %s", (_, f) => {
    expect(isProjectArchive(f)).toBe(true);
  });

  it.each([
    ["a JSON file", file("project.json", "application/json")],
    ["a file inside a .zarr folder", file(".zgroup")],
    ["a name that only contains 'zip'", file("zipped-notes.txt", "text/plain")],
  ])("rejects %s", (_, f) => {
    expect(isProjectArchive(f)).toBe(false);
  });
});

describe("loadProject", () => {
  it("opens a .zip reported with the Windows MIME type", async () => {
    // The reviewer's case: Firefox on Windows labels a downloaded example
    // project `application/x-zip-compressed`, which used to fall through to
    // the folder loader and fail with "Not found: v3 array or group".
    const bytes = await readFile(
      "src/core/file-io/__fixtures__/golden-v2-zarrv2.zip",
    );
    const asFile = new File([new Uint8Array(bytes)], "example.zip", {
      type: "application/x-zip-compressed",
    });

    const { project } = await loadProject(
      { files: [asFile] },
      { cancelled: false },
      () => {},
    );

    expect(project.data.images.ids).toEqual(["image-1", "image-2"]);
  });

  it("rejects a single file that is neither an archive nor in a folder", async () => {
    await expect(
      loadProject(
        { files: [file("notes.json", "application/json")] },
        { cancelled: false },
        () => {},
      ),
    ).rejects.toThrow("This isn't a Piximi project.");
  });
});
