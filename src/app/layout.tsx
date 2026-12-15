import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'MingleRoom｜好話題，從這張牌開始',description:'一人一支手機，玩出你們的共同點。多人破冰互動遊戲：默契同步與價值光譜。'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-Hant" data-scroll-behavior="smooth"><body>{children}</body></html>;}
