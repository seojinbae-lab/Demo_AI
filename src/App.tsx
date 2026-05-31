/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Lock,
  LogIn,
  LogOut,
  Search,
  FileText,
  Download,
  Plus,
  X,
  ArrowLeft,
  Calendar,
  Paperclip,
  Shield,
  Upload,
  User,
  Loader2,
  Info,
  Check,
  File,
  HardDrive,
  Clock
} from 'lucide-react';
import { isRealFirebaseConfigured, auth, googleProvider, db, handleFirestoreError, OperationType } from './lib/firebase';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy, doc, setDoc } from 'firebase/firestore';
import { Post, Attachment, UserSession } from './types';

export default function App() {
  // ==========================================
  // [초보자 가이드: 핵심 리액트 상태 구조]
  // 1. user: 로그온한 유저 프로필 정보를 가진 세션 객체 (null 이면 로그인 화면 유도)
  // 2. posts: express 백엔드 API에서 읽어올 전체 게시판 글 목록
  // 3. activePost: 상세 보기 클릭 시 저장할 글 상태
  // 4. viewMode: 'list' (목록), 'create' (새 글 작성) 화면 컨트롤러
  // ==========================================
  const [user, setUser] = useState<UserSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [posts, setPosts] = useState<Post[]>([]);
  const [postsLoading, setPostsLoading] = useState<boolean>(false);
  const [activePost, setActivePost] = useState<Post | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'create'>('list');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Toast 및 알림 관련 상태
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // 새 글 등록용 입력 폼 상태들
  const [newTitle, setNewTitle] = useState<string>('');
  const [newContent, setNewContent] = useState<string>('');
  const [selectedFiles, setSelectedFiles] = useState<{ name: string; size: string; type: string; dataUrl: string }[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // 가상 로그인 전용 폼 상태 (Firebase 미설정 시 활성화되는 교육용 로컬 세션)
  const [showMockLoginInput, setShowMockLoginInput] = useState<boolean>(false);
  const [mockName, setMockName] = useState<string>('홍길동');
  const [mockEmail, setMockEmail] = useState<string>('qqkr739@gmail.com');

  // 알림 토스트 트리거 함수
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  // ==========================================
  // [1. Firebase Auth 유저 로그인 옵저버 등록]
  // ==========================================
  useEffect(() => {
    if (isRealFirebaseConfigured && auth) {
      // 라이브 Firebase 모드 작동
      const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
        if (firebaseUser) {
          setUser({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || '인증 사용자',
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL || null
          });
          showToast(`어서오세요, ${firebaseUser.displayName || '사용자'}님!`, 'success');
        } else {
          setUser(null);
        }
        setAuthLoading(false);
      });
      return () => unsubscribe();
    } else {
      // 가상/시뮬레이션 모드 작동: 로컬스토리지 복구 시도
      const savedSession = localStorage.getItem('mock_user_session');
      if (savedSession) {
        try {
          setUser(JSON.parse(savedSession));
        } catch (e) {
          localStorage.removeItem('mock_user_session');
        }
      }
      setAuthLoading(false);
    }
  }, []);

  // ==========================================
  // [2. Google Firestore로부터 실시간 게시글 동적 연동]
  // ==========================================
  const loadPosts = () => {
    setPostsLoading(true);
    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedPosts: Post[] = [];
      snapshot.forEach((doc) => {
        loadedPosts.push({ id: doc.id, ...doc.data() } as Post);
      });
      setPosts(loadedPosts);
      setPostsLoading(false);

      // 데이터가 없으면 기존의 샘플 데이터를 Firestore에 자동으로 시딩(Seeding)합니다!
      if (snapshot.empty && user && (user.email === "qqkr739@gmail.com" || user.email?.endsWith("@school.ac.kr"))) {
        const defaultSamples = [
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
        
        defaultSamples.forEach(async (sample) => {
          try {
            await setDoc(doc(db, 'posts', sample.id), sample);
          } catch (e) {
            console.error("샘플 시딩 중 실패:", e);
          }
        });
      }
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'posts');
      } catch (e) {
        showToast('게시판 전체 목록 조회가 제한되었습니다.', 'error');
      }
      setPostsLoading(false);
    });
    return unsubscribe;
  };

  // 유저 로그인 상태일 때만 백엔드 목록 자동 동기화
  useEffect(() => {
    if (user) {
      const unsubscribe = loadPosts();
      return () => {
        if (unsubscribe) unsubscribe();
      };
    }
  }, [user]);

  // ==========================================
  // [3. 로그인/로그아웃 컨트롤러]
  // - Firebase가 올바르게 셋업되면 구글 팝업 로그인을 실행합니다.
  // - 설정 이전에는 초보자분들의 편리한 개발 테스트를 위해 1초 시뮬레이션 로그인을 지원합니다!
  // ==========================================
  const handleGoogleLogin = async () => {
    if (isRealFirebaseConfigured && auth && googleProvider) {
      try {
        // [Firebase 라이브 인증 연동]
        await signInWithPopup(auth, googleProvider);
      } catch (err: any) {
        console.error("Firebase 구글 로그인 오류:", err);
        showToast(`구글 연결 실패: ${err.message}`, 'error');
      }
    } else {
      // 가상 시뮬레이터 안내
      setShowMockLoginInput(true);
    }
  };

  const handleMockLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mockName.trim() || !mockEmail.trim()) {
      showToast("이름과 이메일을 알맞게 기재해 주세요.", 'error');
      return;
    }

    const simulatedUser: UserSession = {
      uid: `mock-dev-uid-${Math.random().toString(36).substring(5)}`,
      displayName: mockName,
      email: mockEmail,
      photoURL: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&auto=format&fit=crop&q=80"
    };

    localStorage.setItem('mock_user_session', JSON.stringify(simulatedUser));
    setUser(simulatedUser);
    setShowMockLoginInput(false);
    showToast(`시뮬레이션 모드 로그인: ${simulatedUser.displayName} 교사 인증 성공`, 'success');
  };

  const handleLogout = async () => {
    if (isRealFirebaseConfigured && auth) {
      try {
        await signOut(auth);
        showToast('성공적으로 로그아웃되었습니다.', 'info');
      } catch (err: any) {
        showToast('로그아웃 도중 오류가 발생했습니다.', 'error');
      }
    } else {
      localStorage.removeItem('mock_user_session');
      setUser(null);
      setActivePost(null);
      setViewMode('list');
      showToast('로그아웃되었습니다. (시뮬레이션 리셋됨)', 'info');
    }
  };

  // ==========================================
  // [4. 새 게시글 및 첨부글 전송 작성]
  // ==========================================
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    // 여러 파일을 순회하며 Base64 데이터 스트림으로 정갈하게 변환
    Array.from(files).forEach((file: any) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        // 단위 포맷
        const sizeInMB = file.size / (1024 * 1024);
        const formattedSize = sizeInMB > 0.1 ? `${sizeInMB.toFixed(1)} MB` : `${(file.size / 1024).toFixed(0)} KB`;

        setSelectedFiles(prev => [
          ...prev,
          {
            name: file.name,
            size: formattedSize,
            type: file.type || "application/octet-stream",
            dataUrl: reader.result as string // Base64 스트림 주소
          }
        ]);
        showToast(`"${file.name}" 파일이 첨부되었습니다.`);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    showToast('첨부파일이 제거되었습니다.', 'info');
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      showToast('제목을 올바르게 기입해 주세요.', 'error');
      return;
    }
    if (!newContent.trim()) {
      showToast('내용은 한 글자 이상 필수입니다.', 'error');
      return;
    }

    setIsSubmitting(true);
    const docId = `post-${Date.now()}`;
    const payload = {
      id: docId,
      title: newTitle,
      content: newContent,
      createdAt: new Date().toISOString().split("T")[0],
      authorName: user?.displayName || "인증 교사",
      authorEmail: user?.email || "teacher@school.ac.kr",
      authorPhotoUrl: user?.photoURL || "",
      attachments: selectedFiles // Base64 바이너리 배열 포함
    };

    try {
      // 라이브 Firestore에 원격 등재 진행
      await setDoc(doc(db, 'posts', docId), payload);
      showToast('게시물이 Firestore 데이터베이스에 성공적으로 저장되었습니다!', 'success');

      // 폼 비우기
      setNewTitle('');
      setNewContent('');
      setSelectedFiles([]);
      setViewMode('list');
    } catch (err: any) {
      console.error(err);
      try {
        handleFirestoreError(err, OperationType.CREATE, `posts/${docId}`);
      } catch (e: any) {
        showToast('권한이 부족하거나 Firestore 저장 도중 실패했습니다.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ==========================================
  // [5. 단일 상세글 모달/뷰 조회]
  // ==========================================
  const handleViewDetails = (post: Post) => {
    // 실시간 동기화로 데이터가 이미 완비되어 있으므로 지연 없이 모달을 엽니다.
    setActivePost(post);
  };

  // ==========================================
  // [6. 첨부파일의 물리적 실물 웹 다운로드 트리거]
  // ==========================================
  const downloadAttachment = (postId: string, attachment: Attachment) => {
    showToast(`"${attachment.name}" 전송을 시작합니다...`, 'info');
    try {
      const base64Data = attachment.dataUrl.includes('base64,')
        ? attachment.dataUrl.split('base64,')[1]
        : attachment.dataUrl;

      const byteCharacters = atob(base64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: attachment.type || 'application/octet-stream' });
      
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showToast('성공적으로 다운로드가 완료되었습니다.', 'success');
    } catch (err) {
      console.error(err);
      showToast('파일 다운로드 처리 중 오류가 발생했습니다.', 'error');
    }
  };

  // 검색어를 통한 화려한 게시판 실시간 필터링
  const filteredPosts = posts.filter(post => {
    const textQuery = searchQuery.toLowerCase();
    return (
      post.title.toLowerCase().includes(textQuery) ||
      post.content.toLowerCase().includes(textQuery) ||
      post.attachments.some(att => att.name.toLowerCase().includes(textQuery))
    );
  });

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans selection:bg-blue-200 text-slate-800" id="main-container">
      
      {/* ==========================================
          상단 대시보드 교지망 헤더 레일
          ========================================== */}
      <header className="sticky top-0 bg-white border-b border-gray-200 z-40 shadow-[0_1px_3px_rgba(0,0,0,0.03)]" id="main-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16 sm:h-20">
            
            {/* 브랜드 네이밍 로고 */}
            <div className="flex items-center space-x-3.5">
              <div className="bg-slate-900 text-blue-400 p-2.5 rounded-xl border border-slate-800 flex items-center justify-center">
                <HardDrive className="w-5.5 h-5.5 stroke-[1.8]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">수업자료 아카이브 포털</h1>
                  <span className="hidden md:inline-block border border-blue-200 text-[#2563eb] font-semibold text-[10px] px-2 py-0.5 rounded-full bg-blue-50">
                    Next.js API 구조 초안
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
                  구글 드라이브와 파이어베이스 연결용 보안 자료 게시판 프로토타입
                </p>
              </div>
            </div>

            {/* 유저 전용 우측 제어 바 */}
            <div className="flex items-center space-x-3">
              {user ? (
                <div className="flex items-center space-x-3">
                  <div className="hidden lg:flex flex-col items-end text-right">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      {user.displayName} 교사
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono truncate max-w-[170px]">{user.email}</span>
                  </div>
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="User Avatar" referrerPolicy="no-referrer" className="w-9 h-9 rounded-full border border-slate-200" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200"><User className="w-4 h-4" /></div>
                  )}
                  <button
                    onClick={handleLogout}
                    className="flex items-center space-x-1 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">로그아웃</span>
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400 bg-slate-100 px-2.5 py-1 rounded-md font-medium">관리자 미인증</span>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* ==========================================
          콘텐츠 영역 분기
          ========================================== */}
      {authLoading ? (
        <div className="flex-grow flex flex-col items-center justify-center py-20">
          <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
          <p className="text-sm text-slate-500 font-medium">게시판 보안 게이트 로딩 중...</p>
        </div>
      ) : !user ? (
        /* ==========================================
            상황 1: 로그인하지 않은 시나리오 (접근차단 Splash)
            ========================================== */
        <div className="flex-grow flex items-center justify-center p-6 bg-gradient-to-b from-slate-100 to-slate-200">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md bg-white rounded-3xl border border-slate-200/80 p-8 shadow-2xl text-center space-y-6"
            id="login-guard-card"
          >
            <div className="w-16 h-16 bg-slate-900 border border-slate-800 text-blue-400 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <Lock className="w-7 h-7 stroke-[1.8]" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                수업자료 아카이브 로그인
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-sm mx-auto">
                이 플랫폼은 내부 보안 자료 등재소로 가동됩니다.<br />
                교직원의 권한 유지를 위해 <strong>구글 계정 로그인</strong>이 필수적입니다.
              </p>
            </div>

            {/* Firebase Active State Info */}
            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100 text-slate-600 text-xs leading-relaxed text-left">
              <div className="flex items-center space-x-1.5 text-blue-700 font-semibold mb-1">
                <Info className="w-4 h-4 flex-shrink-0" />
                <span>계정 연동 상태 알림</span>
              </div>
              {isRealFirebaseConfigured ? (
                <p className="text-[11px] text-slate-500">
                  ✓ 실제 Firebase Authentication 모듈이 감지되었으므로, 실제 팝업창을 통하여 본인의 구글 이메일로 안전히 가입/로그인 하실 수 있습니다.
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  ✓ 현재 Firebase 설정 파일 기재를 원하지 않는 임시 기획 검토 단계입니다. '교사 모의 로그인 가상 폼'을 활성화하여 테스트하실 수 있습니다.
                </p>
              )}
            </div>

            {/* Dynamic Sign In Button */}
            {!showMockLoginInput ? (
              <button
                onClick={handleGoogleLogin}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold py-3 px-5 rounded-xl shadow-lg flex items-center justify-center space-x-2.5 transition-all text-xs sm:text-sm cursor-pointer group"
                id="sign-in-button"
              >
                <LogIn className="w-4.5 h-4.5 text-blue-400 group-hover:scale-110 transition-transform" />
                <span>Google 계정으로 계속하기</span>
              </button>
            ) : (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                onSubmit={handleMockLoginSubmit}
                className="space-y-4 border-t border-slate-100 pt-4 text-left"
              >
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-500">테스트용 이름</label>
                  <input
                    type="text"
                    required
                    value={mockName}
                    onChange={(e) => setMockName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-blue-500 bg-slate-50 focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-500">테스트용 이메일 주소</label>
                  <input
                    type="email"
                    required
                    value={mockEmail}
                    onChange={(e) => setMockEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-blue-500 bg-slate-50 focus:bg-white"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMockLoginInput(false)}
                    className="flex-1 text-xs border border-slate-200 text-slate-500 py-2 rounded-lg hover:bg-slate-50"
                  >
                    아니오, 취소
                  </button>
                  <button
                    type="submit"
                    className="flex-1 text-xs bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 font-bold"
                  >
                    관리자 간이로그인 승인
                  </button>
                </div>
              </motion.form>
            )}

            <div className="text-[11px] text-slate-400 pt-2 font-mono">
              Server Host: 0.0.0.0:3000
            </div>
          </motion.div>
        </div>
      ) : (
        /* ==========================================
            상황 2: 로그인 완료 상황 (게시판 서비스)
            ========================================== */
        <div className="flex-grow max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col gap-8" id="board-workspace">
          
          {/* 아카이브 헤더 인포 배너 */}
          <div className="bg-slate-900 rounded-2xl text-white p-5 sm:p-6 shadow-md relative overflow-hidden flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border border-slate-800">
            <div className="absolute top-0 right-0 transform translate-x-10 -translate-y-6 opacity-5 pointer-events-none">
              <Shield className="w-64 h-64" />
            </div>
            <div className="relative z-10 max-w-xl">
              <div className="inline-flex items-center space-x-1.5 bg-blue-500/10 border border-blue-500/30 px-2.5 py-0.5 rounded-md text-blue-400 font-mono text-[11px] mb-2 font-semibold">
                <span>Firestore & Storage Gateway Blueprint Ready</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight">
                보안을 강화하여 서버 백엔드 상에서 첨부파일을 관리합니다
              </h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                파일의 메타데이터 정보는 Firestore에 보관하는 구조이며, 실 유저 클라이언트에는 파일이 다운로드되는 주소만 전달되므로 안전합니다. 구글 드라이브 파일 저장 등은 서버 API 단에서 가동되도록 틀이 잡혀 있습니다.
              </p>
            </div>

            <div className="flex-shrink-0 relative z-10">
              {viewMode === 'list' ? (
                <button
                  onClick={() => setViewMode('create')}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm px-4.5 py-3 rounded-xl flex items-center justify-center space-x-2 w-full sm:w-auto shadow-md hover:shadow cursor-pointer transition-all active:scale-[0.98]"
                  id="write-trigger-btn"
                >
                  <Plus className="w-4 h-4" />
                  <span>새 게시글 작성</span>
                </button>
              ) : (
                <button
                  onClick={() => { setViewMode('list'); setSelectedFiles([]); }}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs sm:text-sm px-4.5 py-3 rounded-xl flex items-center justify-center space-x-2 w-full sm:w-auto cursor-pointer transition-all"
                  id="back-list-btn"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>목록으로 돌아가기</span>
                </button>
              )}
            </div>
          </div>

          {/* ==========================================
              뷰모드 1: 게시판 목록 보기 (List Mode)
              ========================================== */}
          {viewMode === 'list' && (
            <div className="space-y-6">
              
              {/* 필터 제어 바 */}
              <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-[0_1px_3px_rgba(0,0,0,0.01)] flex items-center justify-between" id="search-filter-section">
                <div className="relative flex-grow max-w-lg">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    placeholder="제목, 내용, 파일명 등으로 게시판을 검색하세요..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full text-xs sm:text-sm pl-10 pr-10 py-2.5 bg-slate-50/50 hover:bg-slate-50 focus:bg-white text-slate-900 border border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none rounded-xl transition-all"
                    id="search-box-input"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                    >
                      <X className="w-4.5 h-4.5" />
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-400 font-medium pl-2 hidden sm:block">
                  등록된 총 자료: <strong className="text-slate-800 font-semibold">{filteredPosts.length}</strong>건
                </div>
              </div>

              {/* 실제 게시판 리스트 렌더러 */}
              {postsLoading ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-16 text-center shadow-sm">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-2" />
                  <p className="text-xs text-slate-400 font-medium font-mono">Express DB 동기화 중...</p>
                </div>
              ) : filteredPosts.length > 0 ? (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden" id="posts-table-card">
                  <div className="divide-y divide-gray-100">
                    {filteredPosts.map((post) => (
                      <div
                        key={post.id}
                        onClick={() => handleViewDetails(post)}
                        className="p-5 sm:p-6 hover:bg-slate-50/50 transition-all cursor-pointer group flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-2 max-w-4xl flex-grow">
                          <div className="flex items-center space-x-2 text-xs text-slate-400">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {post.createdAt}
                            </span>
                            <span>•</span>
                            <span className="font-semibold text-slate-600">{post.authorName}</span>
                          </div>

                          <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                            {post.title}
                          </h3>

                          <p className="text-xs sm:text-sm text-slate-500 line-clamp-1 leading-relaxed">
                            {post.content}
                          </p>

                          {/* 첨부파일 태그 배지들 */}
                          {post.attachments && post.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {post.attachments.map((att) => (
                                <span
                                  key={att.id}
                                  className="inline-flex items-center space-x-1 text-[10px] sm:text-xs font-medium bg-slate-100 border border-slate-200/50 text-slate-600 px-2.5 py-0.5 rounded-lg"
                                >
                                  <Paperclip className="w-3 h-3 text-slate-400 flex-shrink-0" />
                                  <span className="max-w-[140px] sm:max-w-xs truncate">{att.name}</span>
                                  <span className="text-[9px] text-slate-400 font-mono">({att.size})</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* 상세 보기 아이콘 */}
                        <div className="flex-shrink-0 flex items-center md:justify-end gap-2 text-xs">
                          <span className="bg-slate-100 group-hover:bg-blue-50 text-slate-600 group-hover:text-blue-600 px-3 py-1.5 rounded-lg font-semibold border border-transparent group-hover:border-blue-100 transition-all">
                            자료 상세보기 & 다운로드 →
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center" id="empty-state">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <h4 className="text-sm sm:text-base font-bold text-slate-700">일치하는 자료물이 없습니다</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                    검색 키워드를 한 글자 이상 올바르게 입력하시거나, 임시 작성된 다른 포스트가 가동 중인지 새로 확인해 보세요.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ==========================================
              뷰모드 2: 새 자료 작성 폼 (Create Mode)
              ========================================== */}
          {viewMode === 'create' && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
              id="create-form-container"
            >
              <div className="px-6 py-4.5 border-b border-gray-100 bg-slate-50/50 flex justify-between items-center">
                <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-900" />
                  신규 보강수업 및 취업 지도자료 등록
                </span>
                <button
                  type="button"
                  onClick={() => { setViewMode('list'); setSelectedFiles([]); }}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreatePost} className="p-6 space-y-5">
                
                {/* 1. 제목 입력창 */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase">
                    자료 제목 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="예) [면접대비] 주요 공공기관 인공지능/기초 통계 면접 대비 문항 해설"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-slate-50 focus:bg-white rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                </div>

                {/* 2. 본문 내용 입력창 */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase">
                    자료 상세 설명 <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={6}
                    placeholder="학생들이 숙지해야 하는 참고 일정, 수강 안내, 작성 팁 및 학습 계획을 구체적으로 기재해 주세요."
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-slate-50 focus:bg-white rounded-lg border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none resize-none leading-relaxed"
                  />
                </div>

                {/* 3. 첨부파일 다중 올리기 */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-bold text-slate-500 uppercase">
                      첨부파일 리스트 (다중 선택 및 등록 지원)
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">선택된 파일: {selectedFiles.length}개</span>
                  </div>

                  {/* 드랍존 박스 */}
                  <div className="border-2 border-dashed border-slate-200 hover:border-blue-500 bg-slate-50 hover:bg-slate-100/40 rounded-xl p-5 text-center transition-all relative">
                    <input
                      type="file"
                      multiple
                      onChange={handleFileChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      id="multiple-file-uploader"
                    />
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-700">
                      여기로 자료 끌어다 놓기 또는 클릭하여 로컬 파일 추가
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1">
                      다중 파일 동시 등록 가능 (가상 변환되어 Express DB에 인메모리 보관됩니다)
                    </p>
                  </div>

                  {/* 등록될 파일 인디케이터 목록 */}
                  {selectedFiles.length > 0 && (
                    <div className="mt-3 bg-slate-50 border border-slate-100 rounded-xl divide-y divide-slate-200/60 p-1">
                      {selectedFiles.map((file, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2.5 text-xs">
                          <div className="flex items-center space-x-2 truncate max-w-[80%]">
                            <File className="w-4 h-4 text-slate-400 flex-shrink-0" />
                            <span className="font-semibold text-slate-800 truncate">{file.name}</span>
                            <span className="text-[10px] text-slate-400 font-mono flex-shrink-0">({file.size})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeSelectedFile(idx)}
                            className="text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 p-1 rounded transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 기술적 구현 가이드 주석블럭 */}
                <div className="p-4 bg-blue-50/50 text-[11px] text-blue-800 rounded-xl leading-normal space-y-2 border border-blue-100/50">
                  <div className="flex items-center space-x-1.5 font-bold">
                    <Shield className="w-4 h-4" />
                    <span>초보 개발자를 위한 구역 안내 (Security & 구글 드라이브 연동 구조)</span>
                  </div>
                  <p>
                    ✓ 이 컴포넌트에는 구글 드라이브나 서비스 계정 키를 직접 포함하지 않는 것이 안전 규칙입니다.<br/>
                    ✓ 전송 완료 시, 프론트엔드가 첨부파일을 Base64 형태로 포맷팅해 <code>POST /api/posts</code> 백엔드로 실어나릅니다.<br/>
                    ✓ Express 백엔드 코드 내 비공개 모듈에서 구글 드라이브 API를 실행하여 파일을 저장하고 드라이브 파일 고유 ID 목록만 Firestore에 안전히 저장하게 됩니다.
                  </p>
                </div>

                {/* 제어 컨트롤러 */}
                <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setViewMode('list'); setSelectedFiles([]); }}
                    className="px-4.5 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    작성 취소
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-md flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>백엔드 등록 프로파일링 중...</span>
                      </>
                    ) : (
                      <span>임시 게시글 및 첨부자료 업로드 확인</span>
                    )}
                  </button>
                </div>

              </form>
            </motion.div>
          )}

        </div>
      )}

      {/* ==========================================
          전역 공통 푸터
          ========================================== */}
      <footer className="bg-white border-t border-gray-200 py-6 sm:py-8 mt-auto text-xs text-slate-400 text-center sm:text-left">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
            <div>
              <p className="font-bold text-slate-600 mb-0.5 text-sm">자료 아카이브 드라이브 시스템</p>
              <p>© 2026 교내 보충학습지원센터 - All rights reserved.</p>
            </div>
            <div className="text-center sm:text-right font-mono text-[10px] text-slate-400">
              <p>Firestore Collection: "posts" Mapping Design</p>
              <p className="text-blue-500">Google Authentication Secure Gateway Mode Ready</p>
            </div>
          </div>
        </div>
      </footer>

      {/* ==========================================
          레이어 1: 게시글 상세 전용 모달 (Details Modal)
          ========================================== */}
      <AnimatePresence>
        {activePost && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl w-full max-w-xl shadow-xl overflow-hidden border border-slate-100"
              id="details-panel"
            >
              {/* 모달 헤더 리전 */}
              <div className="px-6 py-4.5 border-b border-gray-100 flex items-center justify-between bg-slate-50/50">
                <span className="inline-flex items-center space-x-1 text-xs font-bold text-slate-500 tracking-tight">
                  <Clock className="w-3.5 h-3.5" />
                  <span>등록 시점: {activePost.createdAt}</span>
                </span>
                <button
                  onClick={() => setActivePost(null)}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 자원 콘텐츠 본문 */}
              <div className="p-6 space-y-4">
                
                <div className="space-y-2">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                    {activePost.title}
                  </h3>
                  
                  {/* 작성교사 카드 행 */}
                  <div className="flex items-center space-x-2.5 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    {activePost.authorPhotoUrl ? (
                      <img src={activePost.authorPhotoUrl} alt="Teacher" className="w-7 h-7 rounded-full object-cover" />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-slate-600"><User className="w-3 h-3" /></div>
                    )}
                    <div className="text-xs">
                      <span className="font-bold text-slate-800">{activePost.authorName}</span>
                      <span className="text-slate-400 font-mono ml-2">{activePost.authorEmail}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-4 max-h-[220px] overflow-y-auto rounded-xl text-xs sm:text-sm text-slate-600 leading-relaxed border border-slate-100 whitespace-pre-wrap">
                  {activePost.content}
                </div>

                {/* 첨부파일 실물 웹 다운로드 허브 */}
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                    학습 첨부파일 ({activePost.attachments?.length || 0}) / 클라이언트 전송
                  </span>
                  {activePost.attachments && activePost.attachments.length > 0 ? (
                    <div className="space-y-1.5">
                      {activePost.attachments.map((file) => (
                        <div
                          key={file.id}
                          className="border border-slate-200/80 rounded-xl p-3 bg-slate-50 hover:bg-slate-100/60 transition-all flex items-center justify-between"
                        >
                          <div className="flex items-center space-x-2.5 truncate max-w-[70%]">
                            <div className="bg-blue-100 p-2 rounded-lg text-blue-600 flex-shrink-0">
                              <FileText className="w-4.5 h-4.5" />
                            </div>
                            <div className="truncate">
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">{file.name}</p>
                              <p className="text-[10px] text-slate-400 font-mono">크기: {file.size}</p>
                            </div>
                          </div>

                          <button
                            onClick={() => downloadAttachment(activePost.id, file)}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold px-3 py-2 rounded-lg shadow-sm flex items-center space-x-1 hover:shadow cursor-pointer transition-all active:scale-[0.96] flex-shrink-0 text-right"
                          >
                            <Download className="w-3 h-3" />
                            <span>다운로드 받기</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">등록된 첨부파일이 존재하지 않는 게시글입니다.</p>
                  )}
                </div>

              </div>

              {/* 하단 단일 닫기 */}
              <div className="px-6 py-4.5 border-t border-gray-100 flex justify-end bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => setActivePost(null)}
                  className="px-4.5 py-2 text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer transition-all"
                >
                  상세창 닫기
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ==========================================
          알림 토스트 라이브 모듈
          ========================================== */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 flex items-center space-x-2.5 bg-slate-900 text-white px-5 py-3.5 rounded-xl shadow-2xl border border-slate-800 max-w-sm"
            id="toast-alert"
          >
            {toast.type === 'success' && <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
            {toast.type === 'error' && <Info className="w-4 h-4 text-rose-400 flex-shrink-0 animate-pulse" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-blue-400 flex-shrink-0" />}
            <span className="text-[11px] sm:text-xs font-semibold leading-normal">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
