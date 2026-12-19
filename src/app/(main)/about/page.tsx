import type { Metadata } from "next";

import { ContactLinks } from "@/components/contact-links";
import { EagerImg } from "@/components/eager-img";
import { MetaList } from "@/components/meta-list";
import { PageShell } from "@/components/page-shell";
import { ABOUT, elsewhere, SITE_AUTHOR, SITE_URL } from "@/lib/site";

const canonical = `${SITE_URL}/about`;
const description = `${SITE_AUTHOR.name} · ${SITE_AUTHOR.nameZh} — ${ABOUT.role}`;
export const metadata: Metadata = {
  title: "About",
  description,
  alternates: { canonical },
  openGraph: { url: canonical, title: "About", description },
};

export default function AboutPage() {
  return (
    <PageShell
      kicker={<><span lang="en">About</span> / 关于</>}
      title={SITE_AUTHOR.name}
      titleZh={SITE_AUTHOR.nameZh}
      measure="cover"
      bodyClassName="py-14 lg:py-20"
    >
      <div className="grid gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
        {/* Portrait and the hard facts */}
        <aside className="reveal flex flex-col gap-6">
          <figure className="group m-0">
            <div className="framed aspect-3/4">
              <EagerImg
                src="/images/portrait/silas.webp"
                srcSet="/images/portrait/silas_800.webp 800w, /images/portrait/silas_1600.webp 1200w"
                sizes="(min-width: 1024px) 30vw, 100vw"
                width={1200}
                height={1600}
                alt={`${SITE_AUTHOR.name} · ${SITE_AUTHOR.nameZh}`}
                fetchPriority="high"
                decoding="async"
              />
            </div>
            <figcaption lang="en" className="label-caps mt-3 flex items-baseline justify-between gap-4">
              <span>Fig 1.</span>
              <span>The Creator</span>
            </figcaption>
          </figure>

          <MetaList
            variant="stacked" lang="en"
            items={[
              { term: "Role", desc: ABOUT.role },
              { term: "Affiliation", desc: ABOUT.affiliation },
              { term: "Field", desc: ABOUT.field },
              { term: "Based in", desc: <>Beijing / <span lang="zh-CN">北京</span></> },
              {
                term: "Email",
                desc: SITE_AUTHOR.email,
                href: `mailto:${SITE_AUTHOR.email}`,
              },
            ]}
          />
        </aside>

        {/* Everything else, in horizontal rows rather than a stacked column */}
        <div className="reveal reveal-1 flex flex-col gap-12">
          <Block title="Research" titleZh="研究方向">
            <ul lang="en" className="flex flex-col gap-2.5">
              {ABOUT.research.map((line) => (
                <li key={line} className="text-ink-soft">
                  {line}
                </li>
              ))}
            </ul>
          </Block>

          <Block title="Recently" titleZh="最近在做">
            <ul className="flex flex-col gap-5">
              {ABOUT.recently.map(({ title, body }) => (
                <li key={title}>
                  <p className="font-serif">{title}</p>
                  {body && <p className="mt-1.5 text-ink-soft">{body}</p>}
                </li>
              ))}
            </ul>
          </Block>

          <Block title="Interests" titleZh="兴趣">
            <ul lang="en" className="flex flex-col gap-2.5">
              {ABOUT.interests.map((interest) => (
                <li key={interest} className="text-ink-soft">
                  {interest}
                </li>
              ))}
            </ul>
          </Block>

          <Block title="Gear" titleZh="器材">
            {/* The rows are separated by a dashed half-tone rule, not the
                solid hairline that separates the sections: on a phone the
                two kinds of division sit flush on the same left edge, and
                only the rule itself can say which is which. */}
            <MetaList
              variant="dashed"
              items={ABOUT.gear.map(({ name, detail }) => ({
                term: name,
                desc: <span lang="en">{detail}</span>,
              }))}
            />
          </Block>

          <Block title="Elsewhere" titleZh="别处">
            <ul className="flex flex-col gap-2.5">
              {elsewhere.map(({ label, href }) => (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link text-ink-soft"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <ContactLinks className="mt-4 -ml-3.5" />
          </Block>
        </div>
      </div>
    </PageShell>
  );
}

/** Title on the left third, content on the right — the journal-row shape. */
function Block({
  title,
  titleZh,
  children,
}: {
  title: string;
  titleZh: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-rule pt-6 sm:flex-row sm:gap-10">
      <div className="sm:w-1/4 sm:shrink-0">
        <h2 lang="en" className="font-serif text-lg">{title}</h2>
        <p className="label-caps mt-1">{titleZh}</p>
      </div>
      <div className="sm:flex-1">{children}</div>
    </section>
  );
}
