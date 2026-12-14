export type Role = "admin" | "leader" | "member";

/**
 * 권한 등급 (DB app_user.access_level, V10). The portal role comes from it: super_admin and admin → "admin",
 * leader → "leader", member → "member". Only a 수퍼관리자 may change who is 관리자 or 수퍼관리자.
 */
export type AccessLevel = "super_admin" | "admin" | "leader" | "member";

export type Team = {
  id: string;
  name: string;
  parentId?: string;
  /** URL folder when it differs from id (영업기획팀: /sales/visits). */
  slug?: string;
  /** No 팀원/팀장 split: everyone sees the same screens (임원실: 대표·전무·이사). */
  noRoles?: boolean;
  /** 자회사 (소공·유디피시스): basic home only, no department pages yet. */
  subsidiary?: boolean;
};

export type User = {
  id: string;
  name: string;
  /** 직급, e.g. 차장 (app_user.position) */
  title: string;
  /** 내선번호 */
  ext: string;
  email: string;
  /** Extra addresses that sign in as this user, e.g. a Microsoft account UPN (name@v119n.onmicrosoft.com). */
  aliases?: string[];
  role: Role;
  /** 수퍼관리자 (app_user.access_level = super_admin): may change who is 관리자. Off during a 미리보기. */
  superAdmin?: boolean;
  /** null for admins who sit above the org chart (e.g. 대표님). */
  teamId: string | null;
  /** Technical account (e.g. 시스템 관리자) — hidden from the org chart. */
  system?: boolean;
  /** Test account for checking each department's view (see TEST_ACCOUNTS in lib/db.ts). Hidden from the org chart. */
  test?: boolean;
};

export type ProductStatus = "판매중" | "단종";

export type Product = {
  id: string;
  name: string;
  code: string;
  category: string;
  status: ProductStatus;
  createdAt: string;
};

export type Item = {
  id: string;
  teamId: string;
  ownerId: string;
  title: string;
  createdAt: string;
};

/** 외부 담당자 (e.g. 지자체·발주처 contact) kept by a team. */
export type Contact = {
  id: string;
  teamId: string;
  name: string;
  company: string;
  title: string;
  email: string;
  phone: string;
  memo: string;
  createdAt: string;
};

/** A mail sent from the portal (sent log). */
export type SentMail = {
  id: string;
  teamId: string;
  senderId: string;
  to: string;
  subject: string;
  sentAt: string;
  status: "sent" | "failed";
  error?: string;
};
