import { describe, expect, it } from "vitest";

import { formatTaskDetails, groupTaskDetails } from "./utils";

describe("groupTaskDetails", () => {
  it("returns no groups for no details", () => {
    expect(groupTaskDetails([])).toEqual([]);
  });

  it("groups subjects that share a message, most common first", () => {
    const groups = groupTaskDetails([
      { subject: "a.tif", message: "out of memory" },
      { subject: "b.tif", message: "wrong channels" },
      { subject: "c.tif", message: "wrong channels" },
    ]);

    expect(groups).toEqual([
      { message: "wrong channels", subjects: ["b.tif", "c.tif"] },
      { message: "out of memory", subjects: ["a.tif"] },
    ]);
  });

  it("keeps translations of different raw errors apart", () => {
    const groups = groupTaskDetails([
      { subject: "a.tif", message: "GPU memory", technical: "texture" },
      { subject: "b.tif", message: "GPU memory", technical: "shader" },
      { subject: "c.tif", message: "GPU memory", technical: "texture" },
    ]);

    expect(groups).toEqual([
      {
        message: "GPU memory",
        technical: "texture",
        subjects: ["a.tif", "c.tif"],
      },
      { message: "GPU memory", technical: "shader", subjects: ["b.tif"] },
    ]);
  });

  it("keeps first-seen order between groups of equal size", () => {
    const groups = groupTaskDetails([
      { subject: "a.tif", message: "first" },
      { subject: "b.tif", message: "second" },
    ]);

    expect(groups.map((g) => g.message)).toEqual(["first", "second"]);
  });
});

describe("formatTaskDetails", () => {
  it("lists each message with its subjects indented beneath", () => {
    const text = formatTaskDetails([
      { message: "wrong channels", subjects: ["b.tif", "c.tif"] },
      { message: "out of memory", subjects: ["a.tif"] },
    ]);

    expect(text).toBe(
      "wrong channels\n  b.tif\n  c.tif\n\nout of memory\n  a.tif",
    );
  });

  it("puts the technical text after the message", () => {
    const text = formatTaskDetails([
      { message: "GPU memory", technical: "texture", subjects: ["a.tif"] },
    ]);

    expect(text).toBe("GPU memory\n  (texture)\n  a.tif");
  });
});
