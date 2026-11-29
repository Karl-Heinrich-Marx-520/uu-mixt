import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

type Face = 'uu' | 'mixt';
const versions = new Map<string, string>();
// 固定文件可沿用作者原有资源；版本随图片内容变化，避开 1 天图片缓存。
function assetUrl(path: string) {
  if (!versions.has(path)) versions.set(path, createHash('sha256').update(readFileSync('public' + path)).digest('hex').slice(0, 12));
  return path + '?v=' + versions.get(path);
}
export const avatarUrl = (face: Face) => assetUrl(`/assets/avatars/${face}.jpg`);
export const backgroundUrl = (face: Face) => assetUrl(`/assets/bg/bg-${face}.jpg`);
