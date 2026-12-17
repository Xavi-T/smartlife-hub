import { APP_CONFIG } from "@/lib/appConfig";
import type {
  NutritionPatient,
  NutritionVisit,
} from "@/types/nutrition";
import {
  PATIENT_GROUP_META,
  formatAgeLabel,
  formatDateVN,
} from "@/lib/nutritionHelpers";

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 8,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = "";

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) break;
      } else {
        current = test;
      }
    }

    if (lines.length >= maxLines) break;
    if (current) lines.push(current);
    if (lines.length >= maxLines) break;
  }

  if (lines.length === maxLines && paragraphs.join(" ").length > lines.join(" ").length + 10) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\.+$/, "")}...`;
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateNutritionSlipPngBlob(params: {
  visit: NutritionVisit;
  patient: NutritionPatient;
  shareUrl?: string;
}): Promise<Blob> {
  const { visit, patient } = params;
  const width = 1080;
  const pad = 52;
  const contentWidth = width - pad * 2;
  const fontStack =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';

  // Tạo canvas tạm để tính chiều cao động vừa khít nội dung
  const measureCanvas = document.createElement("canvas");
  measureCanvas.width = width;
  measureCanvas.height = 100;
  const mctx = measureCanvas.getContext("2d")!;

  mctx.font = `400 28px ${fontStack}`;
  const diagnosisLines = visit.diagnosis_summary
    ? wrapTextLines(mctx, visit.diagnosis_summary, contentWidth - 48, 5)
    : [];
  const dietLines = visit.diet_plan
    ? wrapTextLines(mctx, visit.diet_plan, contentWidth - 48, 9)
    : [];
  const homeCareLines = visit.home_care_notes
    ? wrapTextLines(mctx, visit.home_care_notes, contentWidth - 48, 5)
    : [];
  const supplements = Array.isArray(visit.supplement_plan)
    ? visit.supplement_plan.slice(0, 5)
    : [];

  let totalHeight = 310; // Header + Patient info
  totalHeight += 190; // Metrics row
  if (diagnosisLines.length > 0) {
    totalHeight += 88 + diagnosisLines.length * 40 + 24;
  }
  if (dietLines.length > 0) {
    totalHeight += 88 + dietLines.length * 40 + 24;
  }
  if (supplements.length > 0) {
    totalHeight += 84 + supplements.length * 58 + 24;
  }
  if (homeCareLines.length > 0) {
    totalHeight += 88 + homeCareLines.length * 40 + 24;
  }
  if (visit.next_visit_date) {
    totalHeight += 155;
  }
  totalHeight += 150; // Footer

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext("2d")!;

  // Background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, width, totalHeight);

  // Header gradient
  const grad = ctx.createLinearGradient(0, 0, width, 260);
  grad.addColorStop(0, "#047857");
  grad.addColorStop(1, "#0d9488");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 270);

  // Brand title
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 44px ${fontStack}`;
  ctx.fillText(APP_CONFIG.shopName, pad, 82);

  ctx.fillStyle = "#d1fae5";
  ctx.font = `500 24px ${fontStack}`;
  ctx.fillText(APP_CONFIG.shopTagline, pad, 120);

  // Badge PHIẾU TƯ VẤN
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  drawRoundedRect(ctx, width - pad - 330, 42, 330, 54, 27);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText("PHIẾU TƯ VẤN DINH DƯỠNG", width - pad - 308, 77);

  // Patient name & meta inside header
  const displayName = patient.nickname
    ? `${patient.full_name} (${patient.nickname})`
    : patient.full_name;
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 40px ${fontStack}`;
  ctx.fillText(displayName, pad, 198);

  const groupLabel = PATIENT_GROUP_META[patient.patient_group]?.shortLabel || "";
  const ageLabel = formatAgeLabel(
    patient.birth_date,
    patient.patient_group,
    visit.visit_date,
  );
  ctx.fillStyle = "#ecfdf5";
  ctx.font = `500 25px ${fontStack}`;
  ctx.fillText(
    `${groupLabel} • ${patient.gender === "male" ? "Nam" : "Nữ"} • ${ageLabel} • Ngày khám: ${formatDateVN(visit.visit_date)}`,
    pad,
    240,
  );

  let y = 304;

  // Metrics cards (3 columns)
  const cardGap = 20;
  const cardW = (contentWidth - cardGap * 2) / 3;
  const cardH = 148;
  const metrics = [
    {
      label: "CÂN NẶNG",
      value: visit.weight_kg !== null ? `${visit.weight_kg} kg` : "—",
      bg: "#ecfdf5",
      border: "#a7f3d0",
      color: "#065f46",
    },
    {
      label: "CHIỀU CAO",
      value: visit.height_cm !== null ? `${visit.height_cm} cm` : "—",
      bg: "#f0f9ff",
      border: "#bae6fd",
      color: "#075985",
    },
    {
      label:
        patient.patient_group === "pregnant" &&
        visit.extra_metrics?.gestational_weeks
          ? "TUẦN THAI"
          : "CHỈ SỐ BMI",
      value:
        patient.patient_group === "pregnant" &&
        visit.extra_metrics?.gestational_weeks
          ? `${visit.extra_metrics.gestational_weeks} tuần`
          : visit.bmi !== null
            ? String(visit.bmi)
            : "—",
      bg: "#f5f3ff",
      border: "#ddd6fe",
      color: "#5b21b6",
    },
  ];

  metrics.forEach((m, idx) => {
    const cx = pad + idx * (cardW + cardGap);
    ctx.fillStyle = m.bg;
    drawRoundedRect(ctx, cx, y, cardW, cardH, 22);
    ctx.fill();
    ctx.strokeStyle = m.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = m.color;
    ctx.font = `700 20px ${fontStack}`;
    ctx.fillText(m.label, cx + 24, y + 48);

    ctx.font = `800 46px ${fontStack}`;
    ctx.fillText(m.value, cx + 24, y + 112);
  });

  y += cardH + 28;

  const drawTextCard = (
    title: string,
    lines: string[],
    bg: string,
    border: string,
    titleColor: string,
  ) => {
    if (lines.length === 0) return;
    const h = 80 + lines.length * 40;
    ctx.fillStyle = bg;
    drawRoundedRect(ctx, pad, y, contentWidth, h, 22);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = titleColor;
    ctx.font = `700 26px ${fontStack}`;
    ctx.fillText(title, pad + 26, y + 46);

    ctx.fillStyle = "#1e293b";
    ctx.font = `400 28px ${fontStack}`;
    lines.forEach((line, idx) => {
      ctx.fillText(line, pad + 26, y + 92 + idx * 40);
    });

    y += h + 24;
  };

  drawTextCard(
    "ĐÁNH GIÁ TÌNH TRẠNG DINH DƯỠNG",
    diagnosisLines,
    "#ecfdf5",
    "#a7f3d0",
    "#065f46",
  );

  drawTextCard(
    "CHẾ ĐỘ ĂN & DINH DƯỠNG KHUYẾN NGHỊ",
    dietLines,
    "#ffffff",
    "#e2e8f0",
    "#0f172a",
  );

  if (supplements.length > 0) {
    const h = 80 + supplements.length * 58;
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, pad, y, contentWidth, h, 22);
    ctx.fill();
    ctx.strokeStyle = "#99f6e4";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#0f766e";
    ctx.font = `700 26px ${fontStack}`;
    ctx.fillText("HƯỚNG DẪN BỔ SUNG VI CHẤT / DINH DƯỠNG", pad + 26, y + 46);

    supplements.forEach((sup, idx) => {
      const sy = y + 92 + idx * 58;
      ctx.fillStyle = "#0f172a";
      ctx.font = `700 26px ${fontStack}`;
      const line1 = `${idx + 1}. ${sup.name}${sup.dosage ? ` — ${sup.dosage}` : ""}`;
      ctx.fillText(line1.slice(0, 62), pad + 26, sy);

      const subParts = [sup.timing, sup.duration, sup.notes].filter(Boolean);
      if (subParts.length > 0) {
        ctx.fillStyle = "#475569";
        ctx.font = `400 22px ${fontStack}`;
        ctx.fillText(subParts.join(" • ").slice(0, 76), pad + 48, sy + 28);
      }
    });

    y += h + 24;
  }

  drawTextCard(
    "LỜI DẶN THEO DÕI TẠI NHÀ",
    homeCareLines,
    "#fffbeb",
    "#fde68a",
    "#92400e",
  );

  if (visit.next_visit_date) {
    const h = 130;
    ctx.fillStyle = "#eff6ff";
    drawRoundedRect(ctx, pad, y, contentWidth, h, 22);
    ctx.fill();
    ctx.strokeStyle = "#93c5fd";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#1d4ed8";
    ctx.font = `700 24px ${fontStack}`;
    ctx.fillText("LỊCH HẸN TÁI KHÁM ĐỊNH KỲ", pad + 26, y + 44);

    ctx.fillStyle = "#1e3a8a";
    ctx.font = `800 36px ${fontStack}`;
    ctx.fillText(formatDateVN(visit.next_visit_date), pad + 26, y + 92);

    if (visit.next_visit_goal) {
      ctx.fillStyle = "#3b82f6";
      ctx.font = `500 23px ${fontStack}`;
      ctx.fillText(
        `Mục tiêu: ${visit.next_visit_goal}`.slice(0, 62),
        pad + 275,
        y + 90,
      );
    }

    y += h + 24;
  }

  // Footer
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(pad, y, contentWidth, 2);

  ctx.fillStyle = "#0f172a";
  ctx.font = `700 24px ${fontStack}`;
  ctx.fillText(
    `${APP_CONFIG.shopName} • Zalo / SĐT Bác sĩ: ${APP_CONFIG.nutritionDoctor.phone}`,
    pad,
    y + 46,
  );

  ctx.fillStyle = "#64748b";
  ctx.font = `400 21px ${fontStack}`;
  ctx.fillText(APP_CONFIG.shopAddress, pad, y + 82);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Không thể xuất ảnh phiếu tư vấn"));
      },
      "image/png",
      0.95,
    );
  });
}

export async function downloadOrShareSlipPng(params: {
  visit: NutritionVisit;
  patient: NutritionPatient;
  shareUrl?: string;
  preferNativeShare?: boolean;
}): Promise<"shared" | "downloaded"> {
  const blob = await generateNutritionSlipPngBlob(params);
  const safeName = params.patient.full_name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toLowerCase();
  const fileName = `phieu-tu-van-${safeName || "khach-hang"}.png`;
  const file = new File([blob], fileName, { type: "image/png" });

  if (
    params.preferNativeShare &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: `Phiếu tư vấn dinh dưỡng - ${params.patient.full_name}`,
      text: params.shareUrl
        ? `Phiếu tư vấn dinh dưỡng từ ${APP_CONFIG.shopName}. Xem chi tiết: ${params.shareUrl}`
        : `Phiếu tư vấn dinh dưỡng từ ${APP_CONFIG.shopName}`,
      files: [file],
    });
    return "shared";
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return "downloaded";
}
