export const BUTIR_PER_KG = 16;

export const DEFAULT_EGG_REFERENCE_PRICE = 29550;
export const DEFAULT_EGG_GRADE_B_PERCENT = 95;
export const DEFAULT_EGG_GRADE_C_PERCENT = 85;

export const EGG_GRADES = [
  {
    key: "A",
    label: "Grade A",
    pcsField: "eggs_grade_a_pcs",
    priceField: "egg_price_grade_a_per_kg",
    percent: 100
  },
  {
    key: "B",
    label: "Grade B",
    pcsField: "eggs_grade_b_pcs",
    priceField: "egg_price_grade_b_per_kg",
    percent: 95
  },
  {
    key: "C",
    label: "Grade C",
    pcsField: "eggs_grade_c_pcs",
    priceField: "egg_price_grade_c_per_kg",
    percent: 85
  }
];

export function toNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function computeFarmGradePrices(farm) {
  const reference =
    toNumber(farm?.egg_price_reference_per_kg) ||
    toNumber(farm?.default_egg_price_per_kg) ||
    DEFAULT_EGG_REFERENCE_PRICE;
  const bPercent =
    farm?.egg_grade_b_percent !== null && farm?.egg_grade_b_percent !== undefined
      ? toNumber(farm.egg_grade_b_percent)
      : DEFAULT_EGG_GRADE_B_PERCENT;
  const cPercent =
    farm?.egg_grade_c_percent !== null && farm?.egg_grade_c_percent !== undefined
      ? toNumber(farm.egg_grade_c_percent)
      : DEFAULT_EGG_GRADE_C_PERCENT;

  return {
    A: Math.round(reference),
    B: Math.round((reference * bPercent) / 100),
    C: Math.round((reference * cPercent) / 100),
    reference: Math.round(reference),
    referenceDate: farm?.egg_price_reference_date || null,
    source: farm?.egg_price_source || "PIHPS Bank Indonesia",
    bPercent,
    cPercent
  };
}

function hasNumericValue(value) {
  return (
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(Number(value))
  );
}

function firstNumeric(...values) {
  for (const value of values) {
    if (hasNumericValue(value)) return Number(value);
  }
  return 0;
}

export function resolveGradePrices(source, fallback = {}) {
  const fallbackPrices = {
    A: firstNumeric(fallback.A, DEFAULT_EGG_REFERENCE_PRICE),
    B: firstNumeric(
      fallback.B,
      Math.round((DEFAULT_EGG_REFERENCE_PRICE * DEFAULT_EGG_GRADE_B_PERCENT) / 100)
    ),
    C: firstNumeric(
      fallback.C,
      Math.round((DEFAULT_EGG_REFERENCE_PRICE * DEFAULT_EGG_GRADE_C_PERCENT) / 100)
    )
  };

  return {
    A: firstNumeric(source?.A, source?.egg_price_grade_a_per_kg, fallbackPrices.A),
    B: firstNumeric(source?.B, source?.egg_price_grade_b_per_kg, fallbackPrices.B),
    C: firstNumeric(source?.C, source?.egg_price_grade_c_per_kg, fallbackPrices.C)
  };
}

export function getLogGradeCounts(log) {
  const gradeCounts = {
    A: toNumber(log?.eggs_grade_a_pcs),
    B: toNumber(log?.eggs_grade_b_pcs),
    C: toNumber(log?.eggs_grade_c_pcs)
  };
  const hasGradeFields =
    Boolean(log) &&
    (log.eggs_grade_a_pcs !== null && log.eggs_grade_a_pcs !== undefined ||
      log.eggs_grade_b_pcs !== null && log.eggs_grade_b_pcs !== undefined ||
      log.eggs_grade_c_pcs !== null && log.eggs_grade_c_pcs !== undefined);
  const legacyCounts = {
    A: toNumber(log?.eggs_good_pcs),
    B: 0,
    C: toNumber(log?.eggs_cracked_pcs)
  };
  const hasLegacyFields =
    Boolean(log) &&
    (log.eggs_good_pcs !== null && log.eggs_good_pcs !== undefined ||
      log.eggs_cracked_pcs !== null && log.eggs_cracked_pcs !== undefined);

  if (hasGradeFields) {
    const totalGrade = gradeCounts.A + gradeCounts.B + gradeCounts.C;
    const totalLegacy = legacyCounts.A + legacyCounts.C;
    if (totalGrade > 0 || !hasLegacyFields || totalLegacy === 0) {
      return gradeCounts;
    }
  }

  if (hasLegacyFields) return legacyCounts;
  return gradeCounts;
}

export function getLogGradePrices(log, fallbackPrices = {}) {
  return resolveGradePrices(
    {
      A: log?.egg_price_grade_a_per_kg,
      B: log?.egg_price_grade_b_per_kg,
      C: log?.egg_price_grade_c_per_kg
    },
    fallbackPrices
  );
}

export function computeEggValues(counts, prices) {
  const safeCounts = {
    A: toNumber(counts?.A),
    B: toNumber(counts?.B),
    C: toNumber(counts?.C)
  };
  const safePrices = resolveGradePrices(prices);

  const detail = {
    A: gradeValue(safeCounts.A, safePrices.A),
    B: gradeValue(safeCounts.B, safePrices.B),
    C: gradeValue(safeCounts.C, safePrices.C)
  };

  return {
    counts: safeCounts,
    prices: safePrices,
    detail,
    totalPcs: safeCounts.A + safeCounts.B + safeCounts.C,
    goodPcs: safeCounts.A + safeCounts.B,
    totalKgEquivalent: (safeCounts.A + safeCounts.B + safeCounts.C) / BUTIR_PER_KG,
    totalValue: Math.round(detail.A.value + detail.B.value + detail.C.value)
  };
}

export function gradeValue(pcs, pricePerKg) {
  const count = toNumber(pcs);
  const price = toNumber(pricePerKg);
  return {
    pcs: count,
    pricePerKg: price,
    pricePerButir: price / BUTIR_PER_KG,
    value: Math.round((count / BUTIR_PER_KG) * price)
  };
}

export function computeLogEggs(log, fallbackPrices = {}) {
  const counts = getLogGradeCounts(log);
  const prices = getLogGradePrices(log, fallbackPrices);
  return computeEggValues(counts, prices);
}

export function formatGradeBreakdown(counts) {
  return EGG_GRADES.map((grade) => `${grade.label}: ${toNumber(counts?.[grade.key]).toLocaleString("id-ID")}`).join(" • ");
}
