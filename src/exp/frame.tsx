import type { ReactNode } from 'react';
// Website only. See frame.web.tsx.
export const Frame = ({ children }: { children: ReactNode; wide?: boolean }) => children;
export const isKitPath = (_path: string) => false;
