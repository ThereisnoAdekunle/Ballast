export function Preloader({ leaving }: { leaving: boolean }) {
return (
<div className={`boot-loader${leaving ? ' boot-loader-leave' : ''}`} role="status" aria-label="Loading Ballast">
<img src="/logo.svg" alt="" width={96} height={96} className="boot-logo text-text" />
<div className="boot-word" aria-hidden="true">
{'Ballast'.split('').map((ch, i) => (
<span key={i} style={{ animationDelay: `${i * 70}ms` }}>{ch}</span>
))}
</div>
<div className="boot-bar"><span /></div>
</div>
);
}
