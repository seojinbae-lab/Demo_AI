/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

interface ServerAttachment {
  id: string;
  name: string;
  size: string;
  type: string;
  dataUrl?: string; // 첨부파일 가상 바이너리 데이터 (Base64)
  driveFileId?: string; // 비공개 구글 드라이브 파일 ID (추후 백엔드 연동용)
}

interface ServerPost {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  authorName: string;
  authorEmail: string;
  authorPhotoUrl?: string;
  attachments: ServerAttachment[];
}

// 초기 인메모리 게시글 데이터 (서버가 켜져있는 동안 유지되는 백엔드 데이터베이스 역할)
let dbPosts: ServerPost[] = [
  {
    id: "post-1",
    title: "2026학년도 대기업 채용 대비 자기소개서 작성 가이드",
    content: "이 가이드는 대기업 및 견실한 중견기업 입사를 도전하는 학생들을 위해 작성되었습니다. 성장과정, 성격의 장단점, 지원동기, 직무 역량 등 4대 주요 문항의 글자수 배치와 논리 구조를 단계별로 설명합니다. 서식 파일을 다운로드 받아 가이드라인에 맞추어 항목을 완성해 보세요.",
    createdAt: "2026-05-28",
    authorName: "정지원 교사 (취업지원부)",
    authorEmail: "qqkr739@gmail.com",
    authorPhotoUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80",
    attachments: [
      {
        id: "att-1-1",
        name: "대기업_공통_자기소개서_표준_항목_설계_서식.docx",
        size: "145 KB",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        dataUrl: "data:text/plain;base64,64yA6riw7JeFIOqyveyYrCDsnpDquLDshowqs7shnCDtkZz7Y6Y66asLiDsubTrpqzssIOuqqOuTnCDsnrHsnYAg6rO16rCc6ZGc66as6rCcIOyEseyWte2VmeyLnCDquLDsmbAg67mE67K"
      },
      {
        id: "att-1-2",
        name: "2026_취업성공_키워드_추천리스트.pdf",
        size: "1.2 MB",
        type: "application/pdf",
        dataUrl: "data:text/plain;base64,67KE7Iqk7Yq4IOyYgeyXreyXsIOuPhOyEseqzvCDsi6DsmrAg6reAnOulvCDsnYTrgeuyvCDtlIzo66as66as7KeAICDqs7XruYQg"
      }
    ]
  },
  {
    id: "post-2",
    title: "NCS 직업기초능력평가 수리/해결영역 최신 문항 및 개념 가이드 및 해설집",
    content: "공공기관 및 공기업 입사 준비 시 핵심이 되는 NCS 요약본입니다. 수리능력의 도표 계산, 문제해결영역의 참거짓 판별법, 정보역량 등 필수 공식들을 총망라한 슬라이드 자료집입니다. 기출 유형을 철저하게 해설하고 있으니 자습용 교안으로 적극 활용 바랍니다.",
    createdAt: "2026-05-30",
    authorName: "이민우 부장교사 (산학협력부)",
    authorEmail: "minwoo.lee@school.ac.kr",
    authorPhotoUrl: "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=120&auto=format&fit=crop&q=80",
    attachments: [
      {
        id: "att-2-1",
        name: "NCS_수리_및_문제해결_패턴_분석_교안.pdf",
        size: "3.8 MB",
        type: "application/pdf",
        dataUrl: "data:text/plain;base64,TkNTIOybte2VnSDtlbTshKTshKAg7ZCE7YS066as7KCAIOyEnOyLnemgpeyXsIO2XvOyjvO2VmOuKlCDqs7Xsi50="
      }
    ]
  }
];

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON 요청 및 대용량 Base64 파일 업로드를 수용하기 위해 Limit 설정
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // =========================================================================
  // [초보자를 위한 구조 안내 및 개념 설명]
  // 1. 프론트엔드와 백엔드의 완벽한 권한 분리:
  //    구글 드라이브 API 등 핵심 "서비스 계정 키(Service Account Key)"나 비공개 API Key는
  //    클라이언트 브라우저에 노출되면 절대 안 됩니다. (해킹 위험)
  //    따라서 백엔드 서버(Node.js/Express)에서 구글 API를 실행하고, 프론트엔드는 백엔드 주소로만 요청을 보냅니다.
  // 2. 이 서버 상에서는 임시 인메모리(Memory) DB 구조로 게시물을 캐싱 및 조작합니다.
  //    실제 프로덕션 환경의 Firebase 연동 시, 이 경로가 Firestore 클라이언트 기능과 자연스레 조화되도록 주석을 남겼습니다.
  // =========================================================================

  // [API 1] GET /api/posts - 전체 게시글 목록 검색 및 조회
  app.get("/api/posts", (req, res) => {
    try {
      // 최신글이 상단에 올라오도록 역순 정렬 후 전달
      const sortedPosts = [...dbPosts].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      
      // 보안을 위해 전송 시 대용량 Attachment DataUrl은 생략하여 가볍게 만듭니다. (목록조회 최적화)
      const listPayload = sortedPosts.map(post => ({
        ...post,
        attachments: post.attachments.map(att => ({
          id: att.id,
          name: att.name,
          size: att.size,
          type: att.type,
          driveFileId: att.driveFileId
        }))
      }));

      res.status(200).json(listPayload);
    } catch (error: any) {
      res.status(500).json({ error: "게시물을 불러오는 도중 에러가 발생했습니다.", details: error.message });
    }
  });

  // [API 2] GET /api/posts/:id - 게시글의 단일 상세 메타데이터 조회
  app.get("/api/posts/:id", (req, res) => {
    try {
      const postId = req.params.id;
      const post = dbPosts.find(p => p.id === postId);

      if (!post) {
        return res.status(404).json({ error: "해당 ID의 게시물을 찾을 수 없습니다." });
      }

      res.status(200).json(post);
    } catch (error: any) {
      res.status(500).json({ error: "게시글 조익 중 에러 발생", details: error.message });
    }
  });

  // [API 3] POST /api/posts - 새 게시물 업로드
  // - 프론트엔드가 첨부파일 목록(Base64 인코딩)과 게시글 정보를 전송하면 이를 백엔드에서 온전하게 수용합니다.
  app.post("/api/posts", (req, res) => {
    try {
      const { title, content, authorName, authorEmail, authorPhotoUrl, attachments } = req.body;

      if (!title || !content) {
        return res.status(450).json({ error: "제목과 내용은 필수 입력값입니다." });
      }

      // 새 첨부물 구조 설계
      const formattedAttachments: ServerAttachment[] = (attachments || []).map((file: any, index: number) => {
        // [구글 드라이브 연동 로직 위치 가이드]
        // 나중에 Google Drive API 연동 시, 여기서 base64인 소스 파일 데이터(file.data)를 구글 드라이브에 업로드합니다:
        //
        // const driveResponse = await drive.files.create({
        //   requestBody: { name: file.name, parents: [FOLDER_ID] },
        //   media: { body: Buffer.from(file.data.split(',')[1], 'base64'), contentType: file.type }
        // });
        // const driveFileId = driveResponse.data.id;
        
        return {
          id: `att-${Date.now()}-${index}`,
          name: file.name,
          size: file.size,
          type: file.type,
          dataUrl: file.dataUrl || "data:text/plain;base64,ZGVtb2ZpbGU=", // 임시 파일 다운로드용 바이너리 텍스트
          driveFileId: `google-drive-file-id-${Math.random().toString(36).substring(7)}` // 가상의 구글 드라이브 아이디 부여!
        };
      });

      const newPost: ServerPost = {
        id: `post-${Date.now()}`,
        title,
        content,
        createdAt: new Date().toISOString().split("T")[0],
        authorName: authorName || "인증 교사",
        authorEmail: authorEmail || "unknown@school.ac.kr",
        authorPhotoUrl: authorPhotoUrl || "",
        attachments: formattedAttachments
      };

      // 인메모리 Array 디비에 데이터 추가 저장
      dbPosts.push(newPost);

      // [Firestore에 게시글 메타데이터를 저장하는 구조 위치 가이드]
      // 여기서 백엔드 관리자용 Google Firebase Admin SDK를 사용해 Firestore에 게시글을 업로드하도록 치환할 수도 있습니다:
      //
      // await adminFirestore.collection("posts").doc(newPost.id).set({
      //   title: newPost.title,
      //   content: newPost.content,
      //   createdAt: newPost.createdAt,
      //   authorName: newPost.authorName,
      //   authorEmail: newPost.authorEmail,
      //   attachments: formattedAttachments.map(att => ({ id: att.id, name: att.name, size: att.size, type: att.type, driveFileId: att.driveFileId }))
      // });

      res.status(201).json(newPost);
    } catch (error: any) {
      res.status(500).json({ error: "새 게시글을 생성하지 못했습니다.", details: error.message });
    }
  });

  // [API 4] GET /api/posts/[id]/attachments/[attachmentId]/download - 첨부파일 실물 파일 다운로드 API
  // - 프론트엔드에서 특정 글의 첨부파일 다운로드를 요청하면, 알맞은 MIME-Type 및 파일명 강제설정 헤더를 주입해 즉시 웹 다운로드를 실행합니다.
  app.get("/api/posts/:id/attachments/:attachmentId/download", (req, res) => {
    try {
      const { id: postId, attachmentId } = req.params;
      const post = dbPosts.find(p => p.id === postId);

      if (!post) {
        return res.status(404).json({ error: "해당 글이 삭제되었거나 찾을 수 없습니다." });
      }

      const attachment = post.attachments.find(att => att.id === attachmentId);
      if (!attachment) {
        return res.status(404).json({ error: "해당 첨부물을 확인하는 데 실패했습니다." });
      }

      // [구글 드라이브 파일 가져오기 API 흐름 가이드]
      // 나중에 실제 Google Drive 연동 시 구글 API 서비스 계정을 활용해 버퍼로 다운로드 받아 res에 직접 반환하게 됩니다:
      //
      // const driveFile = await drive.files.get({ fileId: attachment.driveFileId, alt: 'media' }, { responseType: 'stream' });
      // res.setHeader('Content-Type', attachment.type);
      // res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(attachment.name)}"`);
      // driveFile.data.pipe(res);

      // 구글드라이브 연동 이전에는 테스트 가능하게 가상 바이너리를 스트림 다운로드로 구현합니다!
      // Base64 포맷 분해
      const base64Data = attachment.dataUrl?.includes("base64,")
        ? attachment.dataUrl.split("base64,")[1]
        : "ZGVtb3NhbXBsZQ=="; // 기본값

      const fileBuffer = Buffer.from(base64Data, "base64");

      // 다운로드 응답 헤더 추가
      // - Content-Disposition을 attachment로 추가하고 파일명을 주면 브라우저에서 '다른 이름으로 저장' 팝업이 활성화됩니다.
      res.setHeader("Content-Type", attachment.type || "application/octet-stream");
      res.setHeader(
        "Content-Disposition", 
        `attachment; filename="${encodeURIComponent(attachment.name)}"`
      );
      res.setHeader("Content-Length", fileBuffer.length);

      res.end(fileBuffer);
    } catch (error: any) {
      res.status(505).json({ error: "파일 스트리밍 다운로드 중 실패하였습니다.", details: error.message });
    }
  });

  // Vite 개발/프로덕션 미들웨어 셋업 체인
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    // Vite의 디바이스 개발 서버를 Express 미들웨어로 마운트
    app.use(vite.middlewares);
  } else {
    // 빌드된 정적 리소스(dist) 서비스
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // SPA 특성을 위해 모든 라우팅을 index.html로 Fallback 바인딩
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[BOARD FULL-STACK APP] Express server running at: http://localhost:${PORT}`);
  });
}

startServer();
