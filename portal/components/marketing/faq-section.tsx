'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import gsap from 'gsap';
import { ChevronDown } from 'lucide-react';
import { Ambient } from "@/components/marketing/ambient";
import { Button } from "@/components/ui/button";
import { WhatsAppIcon } from '@/assets/icons/whatsapp';
import { WHATSAPP_DISPLAY, WHATSAPP_NUMBER, whatsappLink } from '@/lib/whatsapp';
import { faqItemsFor } from "@/lib/content/faq";
import { useLocale, useT } from "@/lib/i18n/client";

// The answers live in `@/lib/content/faq` so the /faq page can build FAQPage
// structured data from the identical text. Rendering reads that one array,
// picked by the visitor's locale.
export default function FaqSection() {
  const locale = useLocale();
  const t = useT();
  const faqItems = faqItemsFor(locale);
  const containerRef = useRef<HTMLDivElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const contentRefs = useRef<(HTMLDivElement | null)[]>([]);
  const chevronRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const setContentRef = useCallback((index: number) => (el: HTMLDivElement | null) => {
    contentRefs.current[index] = el;
  }, []);

  const setChevronRef = useCallback((index: number) => (el: HTMLSpanElement | null) => {
    chevronRefs.current[index] = el;
  }, []);

  // Entrance animation
  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const ctx = gsap.context(() => {
      const heading = el.querySelector('[data-faq-heading]');
      const items = el.querySelectorAll('[data-faq-item]');
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      if (heading) {
        tl.from(heading, { opacity: 0, y: 20, duration: 0.6 }, 0);
      }
      if (items.length > 0) {
        tl.from(items, { opacity: 0, y: 16, duration: 0.4, stagger: 0.06 }, 0.15);
      }
    }, el);
    return () => ctx.revert();
  }, []);

  // Smooth open/close animation
  useEffect(() => {
    faqItems.forEach((_, index) => {
      const content = contentRefs.current[index];
      const chevron = chevronRefs.current[index];
      if (!content || !chevron) return;

      const isOpen = openIndex === index;

      // Use transform-based animation for GPU compositing (no layout thrashing)
      if (isOpen) {
        content.style.willChange = 'height, opacity';
        chevron.style.willChange = 'transform';
      }

      gsap.to(content, {
        height: isOpen ? content.scrollHeight : 0,
        opacity: isOpen ? 1 : 0,
        duration: 0.35,
        ease: 'power2.inOut',
        overwrite: true,
        onComplete: () => {
          if (!isOpen) {
            content.style.willChange = 'auto';
          }
        },
      });

      gsap.to(chevron, {
        rotation: isOpen ? 180 : 0,
        duration: 0.3,
        ease: 'power2.inOut',
        overwrite: true,
        onComplete: () => {
          if (!isOpen) {
            chevron.style.willChange = 'auto';
          }
        },
      });
    });
  }, [openIndex]);

  const toggleItem = useCallback((index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  }, []);

  return (
    <section ref={containerRef} className="relative w-full py-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
      <Ambient />
      <div className="max-w-3xl mx-auto">
        {/* Heading */}
        <div data-faq-heading className="text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl mb-4 text-mkt-ink">
            {t("faq.heading")}
          </h2>
          <p className="text-lg text-mkt-muted">
            {t("faq.subheading")}
          </p>
        </div>

        {/* FAQ Items */}
        <div className="space-y-3">
          {faqItems.map((item, index) => (
            <div
              key={index}
              data-faq-item
              className="rounded-xl border border-mkt-line bg-mkt-surface overflow-hidden transition-colors hover:border-mkt-accent/40"
            >
              {/* Question Button */}
              <Button
                type="button"
                variant="ghost"
                id={`faq-question-${index}`}
                onClick={() => toggleItem(index)}
                className="w-full justify-between rounded-xl px-6 py-5 text-left hover:bg-transparent"
                aria-expanded={openIndex === index}
                aria-controls={`faq-answer-${index}`}
              >
                <span className="text-base font-semibold text-mkt-ink pr-4">
                  {item.question}
                </span>
                <span
                  ref={setChevronRef(index)}
                  className="shrink-0 text-mkt-accent"
                >
                  <ChevronDown className="h-5 w-5" />
                </span>
              </Button>

              {/* Answer — animated height + opacity */}
              <div
                id={`faq-answer-${index}`}
                ref={setContentRef(index)}
                className="overflow-hidden"
                style={{ height: 0, opacity: 0 }}
                role="region"
                aria-labelledby={`faq-question-${index}`}
              >
                <div className="px-6 pb-5 pt-0">
                  <p className="text-sm leading-relaxed text-mkt-muted">
                    {item.answer}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer CTA */}
        <div className="text-center mt-10">
          <p className="text-sm text-mkt-muted">
            {t("faq.stillQuestions")}{' '}
            <a
              href={whatsappLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-mkt-accent font-medium hover:underline underline-offset-4"
            >
              <WhatsAppIcon className="size-3.5" />
              {t("faq.chatWhatsApp")}
            </a>{' '}
            {t("faq.orCall")}{' '}
            <a
              href={`tel:+${WHATSAPP_NUMBER}`}
              className="text-mkt-accent font-medium hover:underline underline-offset-4"
            >
            {WHATSAPP_DISPLAY}
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
