/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Attachment {
  id: string;
  name: string;
  size: string;
  type: string;
  dataUrl?: string; // Base64 encoding resource path
  driveFileId?: string; // 이 필드는 나중에 구글 드라이브 API 연동 시 드라이브 파일 ID를 매핑하는 데 사용됩니다.
}

export interface Post {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  authorName: string;
  authorEmail: string;
  authorPhotoUrl?: string;
  attachments: Attachment[];
}

export interface UserSession {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}
