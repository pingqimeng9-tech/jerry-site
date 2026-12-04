(function () {
  const unavailable = async () => ({ ok: false, error: '账号与互动功能在离线版不可用' });
  window.JerryUpload = {
    isLocal: true,
    async uploadFile(file, options = {}) {
      const response = await fetch(`/api/media/upload?name=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error(`本地媒体服务返回无效响应（${response.status}）`);
      }
      if (!response.ok || !result.ok) throw new Error(result.error || `本地媒体保存失败（${response.status}）`);
      options.onProgress?.(100);
      return result;
    }
  };
  window.JerrySite = {
    init: async () => null,
    onAuthChange(callback) {
      if (typeof callback === 'function') callback(null);
    },
    getUser: () => null,
    isLoggedIn: () => false,
    getMyStatus: async () => ({ points: 0, unlocked_categories: [], category_unlock_times: {} }),
    getMyLikedPosts: async () => [],
    getMyFavoritedPosts: async () => [],
    getComments: async () => [],
    recordView: async () => {},
    signInWithGoogle: unavailable,
    sendEmailCode: unavailable,
    verifyEmailCode: unavailable,
    signOut: async () => {},
    updateProfile: unavailable,
    toggleFavorite: unavailable,
    checkinToday: unavailable,
    toggleLike: unavailable,
    feedZara: unavailable,
    unlockCategory: unavailable,
    postComment: unavailable,
    deleteComment: unavailable
  };

  window.openJerryLoginModal = () => window.alert('离线版不包含账号登录功能。');
  window.openJerryProfileModal = () => window.alert('离线版不包含账号资料功能。');

  function addOfflineNavigation() {
    document.body.classList.add('offline-mode');
    const nav = document.querySelector('nav');
    if (!nav || nav.querySelector('.offline-nav-link')) return;

    const links = nav.querySelector('.links');
    const link = document.createElement('a');
    link.className = 'offline-nav-link';
    link.href = '/offline/editor.html';
    link.textContent = '✍️ 本地编辑';
    link.setAttribute('aria-label', '打开本地文章编辑器');
    if (links) {
      links.append(link);
    } else {
      nav.append(link);
    }

    const style = document.createElement('style');
    style.textContent = `
      .offline-nav-link{display:inline-flex!important;align-items:center;justify-content:center;margin-left:10px;padding:9px 14px;border:1px solid rgba(92,225,230,.38);border-radius:100px;background:rgba(92,225,230,.12);color:#c6ffff!important;font-size:13px;font-weight:700}
      .offline-nav-link:hover{background:rgba(92,225,230,.22)}
      #jerry-auth-slot{display:none!important}
      body.offline-mode .offline-nav-link{white-space:nowrap}
      @media(max-width:820px){nav .offline-nav-link{margin:0 0 0 auto}}
    `;
    document.head.append(style);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addOfflineNavigation, { once: true });
  } else {
    addOfflineNavigation();
  }
})();
