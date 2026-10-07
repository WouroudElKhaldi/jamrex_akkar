// Runs in <head> before the first paint. The root layout is static (cached for every visitor), so it cannot know the
// language on the server: this sets <html lang dir> from the URL (/ar/... or /en/..., staff pages use the admin_lang
// cookie) and the dark theme, so Arabic pages never flash left-to-right. The middleware allows it by its sha256 hash.
export const bootScript = `try{var d=document.documentElement,s=location.pathname.split('/')[1],l=s==='ar'||s==='en'?s:(/(?:^|; )admin_lang=ar(?:;|$)/.test(document.cookie)?'ar':'en');d.lang=l;d.dir=l==='ar'?'rtl':'ltr';var t=localStorage.getItem('theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches))d.classList.add('dark')}catch(e){}`;
