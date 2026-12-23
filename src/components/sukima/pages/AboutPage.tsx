import React from 'react';
import { Caption, HandTitle, InkButton, InkFrame, InkRule, LabelCard, PaperSection } from '../woodcut';
import InkQuote from './InkQuote';
import styles from './about.module.css';
import { BilingualLabel } from '@/components/bilingual';
import { ABOUT } from '@/lib/site';

export default function About() {
    return (
        <>
            <PaperSection as="div" tone="wall" width="wide" space="md">
                <div className={styles.grid}>
                    {/* 左：挂在墙上的主催照片 + 图注展签（桌面跟着滚动停在视口里） */}
                    <div className={styles.visual}>
                        <div className={styles.frameBox}>
                            <InkFrame
                                hang
                                swing
                                size="md"
                                seed={27}
                                nominal={[340, 340]}
                                caption={<Caption size="sm" lang="en">{'Fig 1. The Creator, 2025.'}</Caption>}
                                className={styles.frame}
                            >
                                <img
                                    src={'/images/sukima/authors/xinxian.webp'}
                                    alt="苏心贤"
                                    width={1000}
                                    height={1000}
                                    loading="eager"
                                    decoding="async"
                                />
                            </InkFrame>
                        </div>
                        <InkButton to="/sukima/giclee" size="md">
                            {"我们选择的工艺——Giclée"}
                        </InkButton>
                    </div>

                    {/* 右（手机在下）：一张大展签 */}
                    <LabelCard as="article" nominal={[620, 1000]} seed={35} className={styles.card}>
                        <header className={styles.head}>
                            <HandTitle
                                as="h1"
                                size="title"
                                delay={0.5}
                                className={styles.title}
                                accessibleLabel={
                                    <BilingualLabel
                                        en="About the Organizer"
                                        zh="关于主催"
                                        separator="｜"
                                        order="en-zh"
                                    />
                                }
                            >
                                {'About the Organizer｜关于主催'}
                            </HandTitle>
                            <p className={styles.name}>
                                {"苏心贤"}
                            </p>
                            <p lang="en" className={styles.role}>
                                {"Founder & Chief Developer · Photographer"}
                            </p>
                        </header>

                        <InkRule weight="thin" length={560} seed={11} />

                        <section className={styles.block}>
                            <h2 lang="en" className={styles.blockTitle}>{"Profile"}</h2>
                            <p>
                                <strong lang="en">{"Organizer's Personal Site"}</strong>: <a href="https://fish2lab.com" target="_blank" rel="noopener noreferrer">fish2lab.com</a>
                            </p>
                            <p>
                                <a href="https://research.fish2lab.com" target="_blank" rel="noopener noreferrer">{"研究"}</a>
                                {' / '}
                                <a href="https://portfolio.fish2lab.com" target="_blank" rel="noopener noreferrer">{"胶片作品集"}</a>
                                {' / '}
                                <a href="https://blog.fish2lab.com" target="_blank" rel="noopener noreferrer">{"博客"}</a>
                                {' / '}
                                <a href="https://github.com/fish2lab" target="_blank" rel="noopener noreferrer">GitHub</a>
                            </p>
                            <p>
                                {"北京交通大学博士生，研究递归自我改进（RSI）：模型已经能在 harness 层改进自己，这个循环下一步往哪走、怎样保持可信。此前做 LLM agent 安全。\n                                    也拍中画幅胶片、学数学，关心学习科学和认知安全。"}
                            </p>
                        </section>

                        <InkRule weight="thin" length={560} seed={12} />

                        <section className={styles.block}>
                            <h2 lang="en" className={styles.blockTitle}>{"Recently"}</h2>
                            <ul className={styles.plainList}>
                                {ABOUT.recently.map(({ title, body }) => (
                                    <li key={title}>
                                        <strong>{title}</strong>
                                        {body && <>{"。"}{body}</>}
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <InkRule weight="thin" length={560} seed={13} />

                        <InkQuote className={styles.quote} seed={19} nominal={170}>
                            <p lang="en">
                                {"\"sukima-ml stands for Sukima Moonlight, but Machine Learning? I can do that too 😉\""}
                            </p>
                            <p>
                                {"希望为东方带来更有文化底蕴的制品。\n                                    上学好累，下辈子想做人见人爱的富家天才美少女。"}
                            </p>
                        </InkQuote>

                        <p lang="en" className={styles.notice}>
                            {"* Currently, this circle is just me working solo, but I'm excited about what we'll create together!"}
                        </p>
                    </LabelCard>
                </div>
            </PaperSection>
        </>
    );
}
