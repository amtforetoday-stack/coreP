import { TEAMS } from "./teams";

export const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const mName = (mk: string) => TH_MONTH[Number(mk.slice(5)) - 1];
const EXTRA: Record<string, string> = { ad: "PPM", account: "AM", creative: "Graphic & Editor", creative_marketer: "Content / Creative Marketing", accounting: "Accounting", hr: "HR", influencer: "Influencer", marketing: "Marketing", analytics: "Analytics", seo: "SEO", sales: "Sales" };
export const teamName = (id: string) => EXTRA[id] ?? TEAMS.find((t) => t.id === id)?.name ?? id;
