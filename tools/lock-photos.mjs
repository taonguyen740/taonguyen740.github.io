// Encrypts photos/ into assets/memories.bin. Run from the project folder: node tools/lock-photos.mjs
import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { lock, normalize, unlock } from "../src/vault.js";

const root = new URL("../", import.meta.url);
const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
rl._writeToOutput = () => {}; // do not echo what is typed
async function ask(label) {
  process.stdout.write(label);
  const { value = "" } = await lines.next();
  process.stdout.write("\n");
  return value;
}

const first = await ask("Mật mã (không hiện khi gõ): ");
const second = await ask("Gõ lại lần nữa: ");
rl.close();
if (normalize(first) !== normalize(second)) {
  console.error("Hai lần gõ không giống nhau. Chưa có gì thay đổi, chạy lại nhé.");
  process.exit(1);
}
if (normalize(first).length < 12) {
  console.error("Ngắn quá, dễ bị dò ra. Dùng một câu từ 12 ký tự trở lên.");
  process.exit(1);
}

const captions = JSON.parse(await readFile(new URL("photos/captions.json", root), "utf8"));
const photos = await Promise.all(
  captions.map(async ({ file, ...info }) => {
    const type = TYPES[file.split(".").pop().toLowerCase()];
    if (!type) throw new Error(`Không hỗ trợ định dạng: ${file}`);
    return { ...info, type, bytes: new Uint8Array(await readFile(new URL(`photos/${file}`, root))) };
  }),
);
const sealed = await lock(photos, first);
const check = await unlock(sealed, first);
if (check.length !== photos.length) throw new Error("Kiểm tra lại file đã khóa không khớp");
await writeFile(new URL("assets/memories.bin", root), sealed);
console.log(`Xong: đã khóa ${photos.length} ảnh vào assets/memories.bin (${Math.round(sealed.length / 1024)} KB).`);
