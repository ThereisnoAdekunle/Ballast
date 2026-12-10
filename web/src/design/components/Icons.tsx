/** Official Ballast mark — Waterline: ring + ballast below the waterline. */
export function BallastMark({ size = 22 }: { size?: number }) {
return (
<svg
width={size}
height={size}
viewBox="0 0 256 256"
aria-hidden="true"
className="shrink-0 text-text"
>
<path fill="currentColor" fillRule="evenodd" d="M20 128A108 108 0 1 1 236 128A108 108 0 1 1 20 128Z M40 128A88 88 0 1 0 216 128A88 88 0 1 0 40 128Z"/>
<path fill="currentColor" d="M56.22 146H199.78A74 74 0 0 1 56.22 146Z"/>
</svg>
);
}

export function IconCheckCircle({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.6" />
<path
d="M6.8 10.2L8.9 12.3L13.4 7.8"
stroke="currentColor"
strokeWidth="1.7"
strokeLinecap="round"
strokeLinejoin="round"
/>
</svg>
);
}

export function IconWarnTriangle({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<path
d="M10 3.2L17.3 16H2.7L10 3.2Z"
stroke="currentColor"
strokeWidth="1.6"
strokeLinejoin="round"
/>
<path d="M10 8V11.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
<circle cx="10" cy="13.8" r="0.9" fill="currentColor" />
</svg>
);
}

export function IconBlockOctagon({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<path
d="M6.8 2.5H13.2L17.5 6.8V13.2L13.2 17.5H6.8L2.5 13.2V6.8L6.8 2.5Z"
stroke="currentColor"
strokeWidth="1.6"
strokeLinejoin="round"
/>
<path
d="M7.5 7.5L12.5 12.5M12.5 7.5L7.5 12.5"
stroke="currentColor"
strokeWidth="1.7"
strokeLinecap="round"
/>
</svg>
);
}

export function IconUnavailable({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<circle
cx="10"
cy="10"
r="7.5"
stroke="currentColor"
strokeWidth="1.5"
strokeDasharray="3 2.5"
/>
<path d="M7.2 10H12.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
</svg>
);
}

export function IconWallet({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<rect x="2.5" y="4.5" width="15" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.5" />
<path d="M13 10H17.5" stroke="currentColor" strokeWidth="1.5" />
<circle cx="13.5" cy="10" r="0.9" fill="currentColor" />
</svg>
);
}

export function IconSearch({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<circle cx="8.8" cy="8.8" r="5.5" stroke="currentColor" strokeWidth="1.5" />
<path d="M13 13L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
</svg>
);
}

export function IconRefresh({ className = 'w-4 h-4' }: { className?: string }) {
return (
<svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
<path
d="M16.2 8.5A6.5 6.5 0 0 0 5.1 5.6L3.5 7.2M3.8 11.5A6.5 6.5 0 0 0 14.9 14.4L16.5 12.8"
stroke="currentColor"
strokeWidth="1.5"
strokeLinecap="round"
strokeLinejoin="round"
/>
<path
d="M3.5 4.2V7.2H6.5M16.5 15.8V12.8H13.5"
stroke="currentColor"
strokeWidth="1.5"
strokeLinecap="round"
strokeLinejoin="round"
/>
</svg>
);
}