'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { FaLinkedinIn, FaTwitter, FaBehance, FaInstagram } from 'react-icons/fa';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/client';

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  /** Dictionary key for `role`; falls back to `role` when absent. */
  roleKey?: string;
  image: string;
  social?: {
    twitter?: string;
    linkedin?: string;
    instagram?: string;
    behance?: string;
  };
}

const DEFAULT_MEMBERS: TeamMember[] = [
  {
    id: '1',
    name: 'Louay Rjili',
    role: 'CEO - Executive Lead',
    roleKey: 'mkt.team.role.ceo',
    social: { linkedin: 'https://www.linkedin.com/in/louay-rjili-26401a33a/' },
    image: '/images/team/louay-rjili.png',
  },
  {
    id: '2',
    name: 'Youssef Chaaben',
    role: 'CPO - Product Lead',
    roleKey: 'mkt.team.role.cpo',
    social: { linkedin: 'https://www.linkedin.com/in/youssef-chaaben-7855a2399/' },
    image: '/images/team/youssef-chaaben.png',
  },
  {
    id: '3',
    name: 'Mohamed Ben Tkhayat',
    role: 'CMO - Marketing Lead',
    roleKey: 'mkt.team.role.cmo',
    social: { linkedin: 'https://www.linkedin.com/in/mohamed-ben-tkhayat-b681ab2a2/' },
    image: '/images/team/mohamed-ben-tkhayat.jpg',
  },
  {
    id: '4',
    name: 'Rayen Dellai',
    role: 'CBO - Business Lead',
    roleKey: 'mkt.team.role.cbo',
    social: { linkedin: 'https://www.linkedin.com/in/rayen-dellai-9688a4261/' },
    image: '/images/team/rayen-dellai.png',
  },
  {
    id: '5',
    name: 'Jassem Sghaier',
    role: 'CTO - Technical Lead',
    roleKey: 'mkt.team.role.cto',
    social: { linkedin: 'https://www.linkedin.com/in/jassem-sghaier-0a4373263/' },
    image: '/images/team/jassem-sghaier.png',
  },
];

interface TeamShowcaseProps {
  members?: TeamMember[];
}

export default function TeamShowcase({ members = DEFAULT_MEMBERS }: TeamShowcaseProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  /**
   * Slow reveal on first view.
   *
   * WHY AN IntersectionObserver RATHER THAN ON MOUNT: the section sits well
   * below the fold, so a mount-time tween would finish while nobody is
   * looking. It runs once, when the group is 20% visible.
   *
   * The photos come in first (rise + settle + stagger), the name list follows
   * with a negative offset so the two halves overlap instead of queueing.
   * `clearProps` at the end removes the inline transform/opacity, so the
   * hover tweens and the dimmed-sibling classes own those properties
   * afterwards rather than fighting a leftover inline style.
   *
   * Skipped entirely under `prefers-reduced-motion`, and every tween is
   * killed on unmount.
   */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const photos = Array.from(root.querySelectorAll<HTMLElement>('.team-photo'));
    const rows = Array.from(root.querySelectorAll<HTMLElement>('.team-member-row'));
    if (photos.length === 0 && rows.length === 0) return;

    // `transition: none` for the duration: the cards carry a CSS
    // transition-opacity for the dim-on-hover state, and a CSS transition
    // applies to GSAP's inline writes too. Left on, the two interpolations
    // fight and the sampled opacity dips mid-reveal instead of rising.
    // clearProps below restores the class-driven transition afterwards.
    gsap.set(photos, { opacity: 0, y: 28, scale: 0.94, transition: 'none' });
    gsap.set(rows, { opacity: 0, x: -14, transition: 'none' });

    let timeline: gsap.core.Timeline | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        timeline = gsap
          .timeline({ defaults: { ease: 'power3.out' } })
          .to(photos, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 1.4,
            stagger: 0.12,
            clearProps: 'opacity,transform,transition',
          })
          .to(
            rows,
            { opacity: 1, x: 0, duration: 1.1, stagger: 0.1, clearProps: 'opacity,transform,transition' },
            '-=1.0',
          );
      },
      { threshold: 0.2 },
    );
    observer.observe(root);

    return () => {
      observer.disconnect();
      timeline?.kill();
      gsap.killTweensOf([...photos, ...rows]);
    };
  }, []);

  const col1 = members.filter((_, i) => i % 3 === 0);
  const col2 = members.filter((_, i) => i % 3 === 1);
  const col3 = members.filter((_, i) => i % 3 === 2);

  return (
    <div
      ref={rootRef}
      className="flex flex-col md:flex-row items-start gap-8 md:gap-10 lg:gap-14 select-none w-full max-w-5xl mx-auto py-8 px-4 md:px-6 font-sans"
    >
      {/* ── Left: photo grid ── */}
      <div className="flex gap-2 md:gap-3 flex-shrink-0 overflow-x-auto pb-1 md:pb-0">
        {/* Column 1 */}
        <div className="flex flex-col gap-2 md:gap-3">
          {col1.map((member) => (
            <PhotoCard
              key={member.id}
              member={member}
              className="w-[110px] h-[120px] sm:w-[130px] sm:h-[140px] md:w-[155px] md:h-[165px]"
              hoveredId={hoveredId}
              onHover={setHoveredId}
            />
          ))}
        </div>

        {/* Column 2 */}
        <div className="flex flex-col gap-2 md:gap-3 mt-[48px] sm:mt-[56px] md:mt-[68px]">
          {col2.map((member) => (
            <PhotoCard
              key={member.id}
              member={member}
              className="w-[122px] h-[132px] sm:w-[145px] sm:h-[155px] md:w-[172px] md:h-[182px]"
              hoveredId={hoveredId}
              onHover={setHoveredId}
            />
          ))}
        </div>

        {/* Column 3 */}
        <div className="flex flex-col gap-2 md:gap-3 mt-[22px] sm:mt-[26px] md:mt-[32px]">
          {col3.map((member) => (
            <PhotoCard
              key={member.id}
              member={member}
              className="w-[115px] h-[125px] sm:w-[136px] sm:h-[146px] md:w-[162px] md:h-[172px]"
              hoveredId={hoveredId}
              onHover={setHoveredId}
            />
          ))}
        </div>
      </div>

      {/* ── Right: member name list*/}
      <div className="flex flex-col sm:grid sm:grid-cols-2 md:flex md:flex-col gap-4 md:gap-5 pt-0 md:pt-2 flex-1 w-full">
        {members.map((member) => (
          <MemberRow
            key={member.id}
            member={member}
            hoveredId={hoveredId}
            onHover={setHoveredId}
          />
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   Photo card
───────────────────────────────────────── */

function PhotoCard({
  member,
  className,
  hoveredId,
  onHover,
}: {
  member: TeamMember;
  className: string;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
}) {
  const isActive = hoveredId === member.id;
  const isDimmed = hoveredId !== null && !isActive;

  const cardRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  /**
   * The hover motion, in one place so enter and leave cannot drift apart.
   *
   * WHY GSAP AND NOT A CSS TRANSITION: the two things that should move are on
   * different elements with different timings (the card lifts, the image
   * zooms and loses its grayscale), and a mid-flight reversal has to take
   * over smoothly rather than snap. `overwrite: 'auto'` makes a quick
   * enter/leave retarget from the current value, which a CSS transition
   * restarting from its start value cannot do.
   *
   * The values are deliberately small: a 4px lift plus a 6% zoom reads as
   * "alive" without moving the grid. `power3.out` on the way in, a slightly
   * softer ease on the way out, so the return settles instead of stopping.
   */
  const animate = (active: boolean) => {
    const card = cardRef.current;
    const image = imageRef.current;
    if (!card || !image) return;

    const filter = active ? 'grayscale(0) brightness(1)' : 'grayscale(1) brightness(0.77)';

    // Honour the OS setting: no motion, just the end state.
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      gsap.set(card, { y: 0 });
      gsap.set(image, { scale: 1, filter });
      return;
    }

    gsap.to(card, {
      y: active ? -4 : 0,
      duration: active ? 0.7 : 0.65,
      ease: active ? 'power3.out' : 'power2.out',
      overwrite: 'auto',
    });
    gsap.to(image, {
      scale: active ? 1.06 : 1,
      filter,
      duration: active ? 0.9 : 0.8,
      ease: active ? 'power3.out' : 'power2.inOut',
      overwrite: 'auto',
    });
  };

  // A tween outliving its element keeps a reference to a detached node.
  useEffect(() => {
    const card = cardRef.current;
    const image = imageRef.current;
    return () => {
      if (card) gsap.killTweensOf(card);
      if (image) gsap.killTweensOf(image);
    };
  }, []);

  return (
    <div
      ref={cardRef}
      className={cn(
        'team-photo overflow-hidden rounded-xl cursor-pointer flex-shrink-0 transition-opacity duration-400 will-change-transform',
        className,
        isDimmed ? 'opacity-60' : 'opacity-100',
      )}
      onMouseEnter={() => {
        onHover(member.id);
        animate(true);
      }}
      onMouseLeave={() => {
        onHover(null);
        animate(false);
      }}
    >
      <img
        ref={imageRef}
        src={member.image}
        alt={member.name}
        className="w-full h-full object-cover will-change-transform"
        // A CONSTANT initial value, not one derived from `isActive`: GSAP
        // animates this property, and a state-driven value would be rewritten
        // by React on every hover re-render, snapping the filter to its end
        // state and killing the tween. Constant means React never touches it
        // after mount, so the animation stays GSAP's.
        style={{ filter: 'grayscale(1) brightness(0.77)' }}
      />
    </div>
  );
}

/* ─────────────────────────────────────────
   Member name section
───────────────────────────────────────── */

function MemberRow({
  member,
  hoveredId,
  onHover,
}: {
  member: TeamMember;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
}) {
  const t = useT();
  const isActive = hoveredId === member.id;
  const isDimmed = hoveredId !== null && !isActive;
  const hasSocial = member.social?.twitter ?? member.social?.linkedin ?? member.social?.instagram ?? member.social?.behance;

  return (
    <div
      className={cn(
        'team-member-row cursor-pointer transition-opacity duration-300',
        isDimmed ? 'opacity-50' : 'opacity-100',
      )}
      onMouseEnter={() => onHover(member.id)}
      onMouseLeave={() => onHover(null)}
    >
      {/* Name + social*/}
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            'w-4 h-3 rounded-[5px] flex-shrink-0 transition-all duration-300',
            isActive ? 'bg-foreground w-5' : 'bg-foreground/25',
          )}
        />
        <span
          className={cn(
            'text-base md:text-[18px] font-semibold leading-none tracking-tight transition-colors duration-300',
            isActive ? 'text-foreground' : 'text-foreground/80',
          )}
        >
          {member.name}
        </span>

        {/* Social icons */}
        {hasSocial && (
          <div
            className={cn(
              'flex items-center gap-1.5 ml-0.5 transition-all duration-200',
              // Always in place next to the name; hover only emphasizes it.
              // (The original component hid it until hover, which read as a
              // missing icon once every member had a real profile.)
              isActive
                ? 'opacity-100 translate-x-0'
                : 'opacity-60 translate-x-0',
            )}
          >
            {member.social?.twitter && (
              <a
                href={member.social.twitter}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-all duration-150 hover:scale-110"
                title="X / Twitter"
              >
                <FaTwitter size={10} />
              </a>
            )}
            {member.social?.linkedin && (
              <a
                href={member.social.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-all duration-150 hover:scale-110"
                title="LinkedIn"
              >
                <FaLinkedinIn size={10} />
              </a>
            )}
            {member.social?.instagram && (
              <a
                href={member.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-all duration-150 hover:scale-110"
                title="Instagram"
              >
                <FaInstagram size={10} />
              </a>
            )}
            {member.social?.behance && (
              <a
                href={member.social.behance}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-all duration-150 hover:scale-110"
                title="Behance"
              >
                <FaBehance size={10} />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Role */}
      <p className="mt-1.5 pl-[27px] text-[7px] md:text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
        {member.roleKey ? t(member.roleKey) : member.role}
      </p>
    </div>
  );
}
