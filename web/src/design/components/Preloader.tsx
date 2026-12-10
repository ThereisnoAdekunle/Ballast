export function Preloader({ leaving }: { leaving: boolean }) {
return (
<div className={`boot-loader${leaving ? ' boot-loader-leave' : ''}`} role="status" aria-label="Loading Ballast">
<svg className="boot-logo" width={120} height={120} viewBox="0 0 256 256" aria-hidden="true">
<path fill="currentColor" fillRule="evenodd" d="M20 128A108 108 0 1 1 236 128A108 108 0 1 1 20 128Z M40 128A88 88 0 1 0 216 128A88 88 0 1 0 40 128Z"/>
<path fill="currentColor" d="M56.22 146H199.78A74 74 0 0 1 56.22 146Z"/>
</svg>
<div className="boot-word" aria-hidden="true">
{'Ballast'.split('').map((ch, i) => (
<span key={i} style={{ animationDelay: `${500 + i * 110}ms` }}>{ch}</span>
))}
</div>
<div className="boot-bar"><span /></div>
</div>
);
}
