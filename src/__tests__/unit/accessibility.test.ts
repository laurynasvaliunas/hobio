import fs from "fs";
import path from "path";
import ts from "typescript";

/** Every tappable element needs a role, and a label when it shows no text. */
const root = path.resolve(__dirname, "../../..");
const TOUCHABLE = /^(TouchableOpacity|TouchableWithoutFeedback|Pressable)$/;
const HAS_TEXT = /<(Animated\.)?Text\b|<Card\b|<Badge\b/;

function screens(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return screens(full);
    return e.name.endsWith(".tsx") ? [full] : [];
  });
}

function problems(file: string): string[] {
  const text = fs.readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const attrs = node.attributes.properties.filter(ts.isJsxAttribute).map((a) => a.name.getText());
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      const where = `${path.relative(root, file)}:${line}`;
      if (TOUCHABLE.test(tag)) {
        const inner = ts.isJsxOpeningElement(node) ? node.parent.getText().slice(node.getText().length) : "";
        if (!attrs.includes("accessibilityRole")) found.push(`${where} ${tag} has no role`);
        if (!HAS_TEXT.test(inner) && !attrs.includes("accessibilityLabel")) found.push(`${where} ${tag} has no label`);
      }
      if (tag === "Switch" && !attrs.includes("accessibilityLabel")) found.push(`${where} Switch has no label`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

it("labels every tappable element for screen readers", () => {
  const files = [...screens(path.join(root, "app")), ...screens(path.join(root, "src/components"))];
  expect(files.flatMap(problems)).toEqual([]);
});
