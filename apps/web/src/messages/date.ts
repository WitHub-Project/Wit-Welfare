/** 'YYYY-MM-DD' を「2026年12月28日」の形にする（記事の「内容を資料で確かめた日」。P47-03） */
export function dateJa(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}
