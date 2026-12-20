"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "simulasi-resmi",
    question:
      "Apakah klasifikasi IGRS di portal ini bersifat sertifikat resmi pemerintah?",
    answer:
      "Tidak. Portal Integrated Game Rating System (IGRS) ini merupakan simulasi edukatif berbasis Permenkominfo No. 2 Tahun 2024. Portal ini memodelkan alur pengajuan, pra-analisis AI, dan evaluasi manual secara akademik tanpa menerbitkan sertifikasi hukum resmi.",
  },
  {
    id: "ai-vs-evaluator",
    question:
      "Apa perbedaan antara Pra-Analisis AI dengan Klasifikasi Resmi Evaluator?",
    answer:
      "AI Pre-Rating hanya menganalisis teks deskripsi dan tangkapan layar secara asinkron sebagai asisten internal yang bersifat tidak mengikat. Klasifikasi usia resmi (SU, 3+, 7+, 13+, 15+, 18+) selalu ditetapkan oleh Evaluator manusia melalui peninjauan bukti manual termasuk video gameplay.",
  },
  {
    id: "resmi-vs-komunitas",
    question:
      "Mengapa Rating Resmi IGRS dipisahkan dari Rating Komunitas?",
    answer:
      "Klasifikasi usia resmi didasarkan pada kepatuhan regulasi muatan konten agar aman bagi kelompok umur tertentu, sedangkan rating komunitas mencerminkan opini pemain terhadap kualitas permainan. Keduanya ditampilkan secara terpisah dan tidak saling menimpa.",
  },
  {
    id: "versi-dan-visibilitas",
    question:
      "Apakah game yang masih berstatus Draft atau dalam revisi terlihat oleh publik?",
    answer:
      "Tidak. Seluruh aset dan metadata game berstatus unreleased, draft, atau dalam peninjauan diisolasi di penyimpanan privat. Jika game v1.0 sudah dirilis lalu developer mengajukan pembaruan v2.0, versi v1.0 tetap tayang aman hingga v2.0 disetujui.",
  },
  {
    id: "peran-pengguna",
    question:
      "Bagaimana peran Developer, Evaluator, dan Administrator dibedakan?",
    answer:
      "Developer terverifikasi Admin dapat mengajukan game dan mengunggah aset privat; Evaluator menilai kelayakan konten di Split-Screen Workbench; Administrator memverifikasi studio, mengatur metadata IGRS tanpa mengubah 6 tingkat baku, dan menelusuri log audit append-only.",
  },
];

export function AboutFaqAccordion() {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    "simulasi-resmi": true,
  });

  function toggleItem(id: string) {
    setOpenIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }

  return (
    <div className="space-y-3">
      {FAQ_ITEMS.map((item) => {
        const isOpen = Boolean(openIds[item.id]);
        const regionId = `faq-answer-${item.id}`;

        return (
          <article
            key={item.id}
            className="overflow-hidden rounded-xl border border-border-default bg-surface shadow-xs"
          >
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={regionId}
                onClick={() => toggleItem(item.id)}
                className="flex min-h-12 w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-ink hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary sm:text-base"
              >
                <span>{item.question}</span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-ink-muted transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </h3>
            {isOpen ? (
              <div
                id={regionId}
                className="border-t border-border-default bg-canvas px-5 py-4 text-sm leading-relaxed text-ink-secondary"
              >
                {item.answer}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
