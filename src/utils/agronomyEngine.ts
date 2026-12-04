import type {
  AgeGroupCode,
  BlockProfile,
  FertilizationLog,
  FertilizerDoseItem,
  FertilizerType,
  IncompatibilityWarning,
  LabCorrection,
  LandClass,
  SeedStatus,
  SmartPmhPlan,
  SoilType,
  Topography,
} from '../types/agronomy';

export const FERTILIZER_LABELS: Record<FertilizerType, string> = {
  UREA: 'Urea (46% N)',
  ZA: 'ZA (21% N)',
  RP: 'Rock Phosphate / RP (28% P₂O₅)',
  SP36: 'SP-36 (36% P₂O₅)',
  MOP: 'MOP / KCl (60% K₂O)',
  DOLOMIT: 'Dolomit (18% MgO)',
  BORAT: 'Borat / HGFB (46% B₂O₃)',
  NPK_13_6_27_4: 'NPK 13-6-27-4',
  NPK_15_15_6_4: 'NPK 15-15-6-4',
};

export const ESTIMATED_PRICE_PER_KG_IDR: Record<FertilizerType, number> = {
  UREA: 6200,
  ZA: 4600,
  RP: 4200,
  SP36: 5800,
  MOP: 7400,
  DOLOMIT: 1800,
  BORAT: 22000,
  NPK_13_6_27_4: 8400,
  NPK_15_15_6_4: 8200,
};

export function getSackWeightKg(type: FertilizerType): number {
  return type === 'BORAT' ? 25 : 50;
}

export function classifyLand(soilType: SoilType, topography: Topography): LandClass {
  if (soilType === 'peat') return 'GAMBUT';
  if (soilType === 'sandy' || topography === 'hilly') return 'S3';
  if (soilType === 'mineral_fertile' && topography === 'flat') return 'S1';
  return 'S2';
}

export function getAgeGroup(
  plantingYear: number,
  currentYear: number = 2026
): {
  ageYears: number;
  ageGroup: AgeGroupCode;
  ageLabel: string;
  doseMultiplier: number;
  yieldMultiplier: number;
} {
  const ageYears = Math.max(0, currentYear - plantingYear);
  if (ageYears <= 1) {
    return {
      ageYears,
      ageGroup: 'TBM_1',
      ageLabel: 'TBM 1 (≤1 thn)',
      doseMultiplier: 0.35,
      yieldMultiplier: 0,
    };
  }
  if (ageYears === 2) {
    return {
      ageYears,
      ageGroup: 'TBM_2',
      ageLabel: 'TBM 2 (2 thn)',
      doseMultiplier: 0.5,
      yieldMultiplier: 0,
    };
  }
  if (ageYears === 3) {
    return {
      ageYears,
      ageGroup: 'TBM_3',
      ageLabel: 'TBM 3 (3 thn)',
      doseMultiplier: 0.68,
      yieldMultiplier: 0.35,
    };
  }
  if (ageYears <= 8) {
    return {
      ageYears,
      ageGroup: 'TM_MUDA',
      ageLabel: 'TM Muda (4–8 thn)',
      doseMultiplier: 0.85,
      yieldMultiplier: 0.8,
    };
  }
  if (ageYears <= 15) {
    return {
      ageYears,
      ageGroup: 'TM_PRIMA',
      ageLabel: 'TM Prima (9–15 thn)',
      doseMultiplier: 1.0,
      yieldMultiplier: 1.0,
    };
  }
  return {
    ageYears,
    ageGroup: 'TM_TUA',
    ageLabel: 'TM Tua (≥16 thn)',
    doseMultiplier: 0.9,
    yieldMultiplier: 0.85,
  };
}

interface BaseLandMatrix {
  UREA: number;
  RP: number;
  MOP: number;
  DOLOMIT: number;
  BORAT: number;
  targetYieldTonHaYr: number;
}

const TM_PRIMA_BASE_MATRIX: Record<LandClass, BaseLandMatrix> = {
  S1: { UREA: 2.25, RP: 1.25, MOP: 2.5, DOLOMIT: 1.25, BORAT: 0.1, targetYieldTonHaYr: 30.0 },
  S2: { UREA: 2.5, RP: 1.5, MOP: 2.75, DOLOMIT: 1.5, BORAT: 0.1, targetYieldTonHaYr: 26.0 },
  S3: { UREA: 2.75, RP: 1.75, MOP: 3.0, DOLOMIT: 1.75, BORAT: 0.12, targetYieldTonHaYr: 22.0 },
  GAMBUT: { UREA: 1.75, RP: 1.5, MOP: 3.5, DOLOMIT: 1.5, BORAT: 0.15, targetYieldTonHaYr: 23.0 },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function calculateSmartPmhPlan(
  block: Pick<
    BlockProfile,
    'area_ha' | 'planting_year' | 'total_palms' | 'soil_type' | 'topography' | 'seed_status' | 'lab_correction'
  >,
  options: { currentYear?: number; applyLabCorrection?: boolean } = {}
): SmartPmhPlan {
  const currentYear = options.currentYear ?? 2026;
  const applyLab = options.applyLabCorrection ?? false;

  const landClass = classifyLand(block.soil_type, block.topography);
  const sph = block.area_ha > 0 ? Math.round(block.total_palms / block.area_ha) : 0;
  const ageMeta = getAgeGroup(block.planting_year, currentYear);
  const base = TM_PRIMA_BASE_MATRIX[landClass];

  const seedCalibration: number = block.seed_status === 'non_certified' ? 0.75 : 1.0;
  const isHypotheticalBlanket = block.seed_status === 'non_certified';

  const splitsPerYear: 2 | 3 =
    block.soil_type === 'sandy' || block.soil_type === 'peat' || block.topography === 'hilly' ? 3 : 2;

  const splitReason =
    splitsPerYear === 3
      ? 'Tanah berpasir / gambut / berbukit: aplikasi dipecah 3×/tahun untuk menekan pencucian hara (leaching).'
      : 'Tanah mineral datar/bergelombang: aplikasi dibagi 2×/tahun (Semester 1 & Semester 2).';

  const scheduleLabels =
    splitsPerYear === 3
      ? ['Aplikasi 1 (Awal Musim Hujan)', 'Aplikasi 2 (Pertengahan Tahun)', 'Aplikasi 3 (Akhir Musim Hujan)']
      : ['Semester 1 (Jan–Jun)', 'Semester 2 (Jul–Des)'];

  // Lab LSU #17 & SSU correction factors (only when applyLab && lab_correction present)
  const lab: LabCorrection | undefined = applyLab ? block.lab_correction : undefined;
  const antagonismAlerts: string[] = [];
  const labAdjustmentNotes: string[] = [];

  let nFactor = 1.0;
  let pFactor = 1.0;
  let kFactor = 1.0;
  let mgFactor = 1.0;

  if (lab) {
    if (lab.lsuNPercent !== undefined && lab.lsuNPercent < 2.5) {
      nFactor = 1.1;
      labAdjustmentNotes.push(`LSU N (${lab.lsuNPercent}%) di bawah ambang 2.5%: dosis Urea dinaikkan +10%.`);
    }
    if (lab.lsuPPercent !== undefined && lab.lsuPPercent < 0.15) {
      pFactor = 1.1;
      labAdjustmentNotes.push(`LSU P (${lab.lsuPPercent}%) di bawah ambang 0.15%: dosis RP dinaikkan +10%.`);
    }
    if (lab.lsuKPercent !== undefined && lab.lsuKPercent < 1.0) {
      kFactor = 1.15;
      labAdjustmentNotes.push(`LSU K (${lab.lsuKPercent}%) di bawah ambang 1.0%: dosis MOP dinaikkan +15%.`);
    }
    if (lab.lsuMgPercent !== undefined && lab.lsuMgPercent < 0.25) {
      mgFactor = 1.2;
      labAdjustmentNotes.push(`LSU Mg (${lab.lsuMgPercent}%) di bawah ambang 0.25%: dosis Dolomit dinaikkan +20%.`);
    }
    if (lab.ssuPh !== undefined && lab.ssuPh < 4.5) {
      mgFactor = Math.max(mgFactor, 1.15);
      labAdjustmentNotes.push(`SSU pH tanah masam (${lab.ssuPh} < 4.5): penyesuaian Dolomit minimal +15%.`);
    }

    // Antagonisme K-Mg check
    if (
      lab.lsuKPercent !== undefined &&
      lab.lsuMgPercent !== undefined &&
      lab.lsuMgPercent > 0 &&
      (lab.lsuKPercent / lab.lsuMgPercent > 5.0 || (lab.lsuKPercent > 1.25 && lab.lsuMgPercent < 0.24))
    ) {
      const ratio = round2(lab.lsuKPercent / lab.lsuMgPercent);
      antagonismAlerts.push(
        `Antagonisme Hara K–Mg Terdeteksi (Rasio K/Mg = ${ratio}:1): Kadar Kalium tinggi menekan serapan Magnesium. Prioritaskan Dolomit terlebih dahulu dan tahan penambahan MOP berlebih.`
      );
    }
  }

  const rawDoses: Array<{
    type: 'UREA' | 'RP' | 'MOP' | 'DOLOMIT' | 'BORAT';
    name: string;
    baseKg: number;
    labMult: number;
  }> = [
    { type: 'UREA', name: 'Urea (46% N)', baseKg: base.UREA, labMult: nFactor },
    { type: 'RP', name: 'Rock Phosphate (28% P₂O₅)', baseKg: base.RP, labMult: pFactor },
    { type: 'MOP', name: 'MOP / KCl (60% K₂O)', baseKg: base.MOP, labMult: kFactor },
    { type: 'DOLOMIT', name: 'Dolomit (18% MgO)', baseKg: base.DOLOMIT, labMult: mgFactor },
    { type: 'BORAT', name: 'Borat / HGFB (46% B₂O₃)', baseKg: base.BORAT, labMult: 1.0 },
  ];

  const doses: FertilizerDoseItem[] = rawDoses.map((item) => {
    const kgPerPalmPerYear = round2(item.baseKg * ageMeta.doseMultiplier * seedCalibration * item.labMult);
    const kgPerApplication = round2(kgPerPalmPerYear / splitsPerYear);
    const totalKgYear = round1(kgPerPalmPerYear * block.total_palms);
    const sackWeightKg = getSackWeightKg(item.type);
    const totalSacksYear = totalKgYear > 0 ? Math.ceil(totalKgYear / sackWeightKg) : 0;
    const sacksPerApplication = totalKgYear > 0 ? Math.ceil(totalKgYear / splitsPerYear / sackWeightKg) : 0;
    return {
      type: item.type,
      name: item.name,
      kgPerPalmPerYear,
      kgPerApplication,
      totalKgYear,
      totalSacksYear,
      sacksPerApplication,
      sackWeightKg,
      estimatedUnitCostIdr: ESTIMATED_PRICE_PER_KG_IDR[item.type],
    };
  });

  const targetYieldTonHaYr = round1(base.targetYieldTonHaYr * ageMeta.yieldMultiplier * seedCalibration);

  return {
    landClass,
    sph,
    ageYears: ageMeta.ageYears,
    ageGroup: ageMeta.ageGroup,
    ageLabel: ageMeta.ageLabel,
    targetYieldTonHaYr,
    calibrationFactor: seedCalibration,
    isHypotheticalBlanket,
    splitsPerYear,
    splitReason,
    scheduleLabels,
    doses,
    antagonismAlerts,
    labAdjustmentNotes,
  };
}

function diffDaysInclusive(dateA: string, dateB: string): number {
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return 999;
  return Math.round(Math.abs(msA - msB) / (1000 * 60 * 60 * 24));
}

export function checkFertilizerIncompatibility(
  newType: FertilizerType,
  newDate: string,
  existingBlockLogs: FertilizationLog[]
): IncompatibilityWarning {
  const isAmmoniumSource = (t: FertilizerType) => t === 'UREA' || t === 'ZA';
  const isDolomit = (t: FertilizerType) => t === 'DOLOMIT';
  const isPhosphateForDolomit = (t: FertilizerType) => t === 'RP' || t === 'SP36';
  const isBorat = (t: FertilizerType) => t === 'BORAT';

  const conflictingLogs: IncompatibilityWarning['conflictingLogs'] = [];
  const noPhysicalMixNotices: string[] = [];

  for (const log of existingBlockLogs) {
    const daysApart = diffDaysInclusive(newDate, log.date);

    // 21-day HIGH_BLOCK: DOLOMIT vs UREA / ZA
    if (
      daysApart < 21 &&
      ((isAmmoniumSource(newType) && isDolomit(log.fertilizer_type)) ||
        (isDolomit(newType) && isAmmoniumSource(log.fertilizer_type)))
    ) {
      conflictingLogs.push({
        logId: log.id,
        date: log.date,
        fertilizerType: log.fertilizer_type,
        daysApart,
        riskLevel: 'HIGH_BLOCK',
        minGapDays: 21,
        reason: `HIGH_BLOCK · Risiko volatilisasi amonia (NH₃): ${FERTILIZER_LABELS[newType]} & ${FERTILIZER_LABELS[log.fertilizer_type]} hanya berjarak ${daysApart} hari (wajib jeda minimal 21 hari).`,
      });
    } else if (
      // 14-day MEDIUM_WARN: DOLOMIT vs RP / SP36
      daysApart < 14 &&
      ((isPhosphateForDolomit(newType) && isDolomit(log.fertilizer_type)) ||
        (isDolomit(newType) && isPhosphateForDolomit(log.fertilizer_type)))
    ) {
      const targetMsg =
        newType === 'RP' || log.fertilizer_type === 'RP'
          ? 'kenaikan pH lokal Dolomit menghambat pelarutan Rock Phosphate'
          : 'risiko fiksasi fosfat (P tidak terserap)';
      conflictingLogs.push({
        logId: log.id,
        date: log.date,
        fertilizerType: log.fertilizer_type,
        daysApart,
        riskLevel: 'MEDIUM_WARN',
        minGapDays: 14,
        reason: `MEDIUM_WARN · Risiko fiksasi fosfat / ${targetMsg}: ${FERTILIZER_LABELS[newType]} & ${FERTILIZER_LABELS[log.fertilizer_type]} berjarak ${daysApart} hari (wajib jeda minimal 14 hari).`,
      });
    } else if (
      // 0-day NO_PHYSICAL_MIX: BORATE_46 vs UREA
      daysApart === 0 &&
      ((newType === 'UREA' && isBorat(log.fertilizer_type)) ||
        (isBorat(newType) && log.fertilizer_type === 'UREA'))
    ) {
      noPhysicalMixNotices.push(
        `NO_PHYSICAL_MIX (0 hari): ${FERTILIZER_LABELS[newType]} & ${FERTILIZER_LABELS[log.fertilizer_type]} boleh ditabur di hari yang sama di piringan secara terpisah, tetapi DILARANG dicampur kering dalam satu wadah (higroskopis/menggumpal).`
      );
    }
  }

  // Always remind NO_PHYSICAL_MIX if Urea or Borat is chosen
  if (newType === 'UREA') {
    noPhysicalMixNotices.push(
      'Larangan Campur Kering (NO_PHYSICAL_MIX): Urea DILARANG dicampur kering dalam satu wadah dengan Borate 46 maupun Samhumat Basic Compound (pH 8,8).'
    );
  } else if (newType === 'BORAT') {
    noPhysicalMixNotices.push(
      'Larangan Campur Kering (NO_PHYSICAL_MIX): Borate 46 boleh ditabur hari yang sama di piringan dengan Urea, tetapi DILARANG dicampur kering dalam satu wadah.'
    );
  }

  const highestRisk: IncompatibilityWarning['riskLevel'] = conflictingLogs.some(
    (c) => c.riskLevel === 'HIGH_BLOCK'
  )
    ? 'HIGH_BLOCK'
    : conflictingLogs.length > 0
    ? 'MEDIUM_WARN'
    : noPhysicalMixNotices.length > 0
    ? 'NO_PHYSICAL_MIX'
    : 'NONE';

  const requiredMinGapDays = conflictingLogs.some((c) => c.minGapDays === 21)
    ? 21
    : conflictingLogs.some((c) => c.minGapDays === 14)
    ? 14
    : undefined;

  if (conflictingLogs.length === 0) {
    return {
      hasConflict: false,
      severity: 'none',
      riskLevel: highestRisk,
      conflictingLogs: [],
      summary: '',
      noPhysicalMixNotices,
    };
  }

  return {
    hasConflict: true,
    severity: 'danger',
    riskLevel: highestRisk,
    requiredMinGapDays,
    conflictingLogs,
    summary: conflictingLogs[0].reason,
    noPhysicalMixNotices,
  };
}

export type SingleSubstitutionPair = 'UREA_TO_ZA' | 'ZA_TO_UREA' | 'RP_TO_SP36' | 'SP36_TO_RP';

export interface SingleSubstitutionResult {
  pair: SingleSubstitutionPair;
  sourceLabel: string;
  targetLabel: string;
  nutrientName: string;
  pureNutrientKg: number;
  targetKg: number;
  targetSacks: number;
  sackWeightKg: number;
}

export function convertSingleFertilizer(
  pair: SingleSubstitutionPair,
  sourceKg: number
): SingleSubstitutionResult {
  const safeKg = Math.max(0, sourceKg);
  switch (pair) {
    case 'UREA_TO_ZA': {
      const pureN = round2(safeKg * 0.46);
      const targetKg = round2(pureN / 0.21);
      return {
        pair,
        sourceLabel: 'Urea (46% N)',
        targetLabel: 'ZA (21% N)',
        nutrientName: 'Nitrogen (N)',
        pureNutrientKg: pureN,
        targetKg,
        targetSacks: targetKg > 0 ? Math.ceil(targetKg / 50) : 0,
        sackWeightKg: 50,
      };
    }
    case 'ZA_TO_UREA': {
      const pureN = round2(safeKg * 0.21);
      const targetKg = round2(pureN / 0.46);
      return {
        pair,
        sourceLabel: 'ZA (21% N)',
        targetLabel: 'Urea (46% N)',
        nutrientName: 'Nitrogen (N)',
        pureNutrientKg: pureN,
        targetKg,
        targetSacks: targetKg > 0 ? Math.ceil(targetKg / 50) : 0,
        sackWeightKg: 50,
      };
    }
    case 'RP_TO_SP36': {
      const pureP = round2(safeKg * 0.28);
      const targetKg = round2(pureP / 0.36);
      return {
        pair,
        sourceLabel: 'Rock Phosphate / RP (28% P₂O₅)',
        targetLabel: 'SP-36 (36% P₂O₅)',
        nutrientName: 'Fosfat (P₂O₅)',
        pureNutrientKg: pureP,
        targetKg,
        targetSacks: targetKg > 0 ? Math.ceil(targetKg / 50) : 0,
        sackWeightKg: 50,
      };
    }
    case 'SP36_TO_RP': {
      const pureP = round2(safeKg * 0.36);
      const targetKg = round2(pureP / 0.28);
      return {
        pair,
        sourceLabel: 'SP-36 (36% P₂O₅)',
        targetLabel: 'Rock Phosphate / RP (28% P₂O₅)',
        nutrientName: 'Fosfat (P₂O₅)',
        pureNutrientKg: pureP,
        targetKg,
        targetSacks: targetKg > 0 ? Math.ceil(targetKg / 50) : 0,
        sackWeightKg: 50,
      };
    }
  }
}

export type NpkFormulaCode = 'NPK_13_6_27_4' | 'NPK_15_15_6_4';

export interface NpkConversionResult {
  formula: NpkFormulaCode;
  formulaLabel: string;
  limitingNutrient: 'N' | 'P₂O₅' | 'K₂O' | 'MgO';
  npkKg: number;
  npkSacks: number;
  requiredNutrientsKg: { N: number; P2O5: number; K2O: number; MgO: number };
  suppliedByNpkKg: { N: number; P2O5: number; K2O: number; MgO: number };
  topUpSingleKg: {
    UREA: number;
    RP: number;
    MOP: number;
    DOLOMIT: number;
  };
  topUpSacks: {
    UREA: number;
    RP: number;
    MOP: number;
    DOLOMIT: number;
  };
}

const NPK_GRADE_FRACTIONS: Record<
  NpkFormulaCode,
  { label: string; N: number; P2O5: number; K2O: number; MgO: number }
> = {
  NPK_13_6_27_4: { label: 'NPK 13-6-27-4', N: 0.13, P2O5: 0.06, K2O: 0.27, MgO: 0.04 },
  NPK_15_15_6_4: { label: 'NPK 15-15-6-4', N: 0.15, P2O5: 0.15, K2O: 0.06, MgO: 0.04 },
};

/**
 * Converts a single-fertilizer plan (Urea, RP, MOP, Dolomit kg) into compound NPK
 * using the limiting nutrient anchor method so NO nutrient exceeds its target dose (zero overdose),
 * and outputs the exact remaining single-fertilizer top-up required.
 */
export function convertToCompoundNpk(
  singlePlanKg: { ureaKg: number; rpKg: number; mopKg: number; dolomitKg: number },
  formula: NpkFormulaCode
): NpkConversionResult {
  const grade = NPK_GRADE_FRACTIONS[formula];

  const reqN = Math.max(0, singlePlanKg.ureaKg * 0.46);
  const reqP = Math.max(0, singlePlanKg.rpKg * 0.28);
  const reqK = Math.max(0, singlePlanKg.mopKg * 0.6);
  const reqMg = Math.max(0, singlePlanKg.dolomitKg * 0.18);

  const candidates: Array<{ nutrient: 'N' | 'P₂O₅' | 'K₂O' | 'MgO'; maxNpkKg: number }> = [
    { nutrient: 'N', maxNpkKg: reqN / grade.N },
    { nutrient: 'P₂O₅', maxNpkKg: reqP / grade.P2O5 },
    { nutrient: 'K₂O', maxNpkKg: reqK / grade.K2O },
    { nutrient: 'MgO', maxNpkKg: reqMg / grade.MgO },
  ];

  candidates.sort((a, b) => a.maxNpkKg - b.maxNpkKg);
  const limiting = candidates[0];
  const npkKg = round1(limiting.maxNpkKg);
  const npkSacks = npkKg > 0 ? Math.ceil(npkKg / 50) : 0;

  const supN = round2(npkKg * grade.N);
  const supP = round2(npkKg * grade.P2O5);
  const supK = round2(npkKg * grade.K2O);
  const supMg = round2(npkKg * grade.MgO);

  const remN = Math.max(0, reqN - supN);
  const remP = Math.max(0, reqP - supP);
  const remK = Math.max(0, reqK - supK);
  const remMg = Math.max(0, reqMg - supMg);

  const topUpUrea = round1(remN / 0.46);
  const topUpRp = round1(remP / 0.28);
  const topUpMop = round1(remK / 0.6);
  const topUpDolomit = round1(remMg / 0.18);

  return {
    formula,
    formulaLabel: grade.label,
    limitingNutrient: limiting.nutrient,
    npkKg,
    npkSacks,
    requiredNutrientsKg: {
      N: round2(reqN),
      P2O5: round2(reqP),
      K2O: round2(reqK),
      MgO: round2(reqMg),
    },
    suppliedByNpkKg: {
      N: supN,
      P2O5: supP,
      K2O: supK,
      MgO: supMg,
    },
    topUpSingleKg: {
      UREA: topUpUrea,
      RP: topUpRp,
      MOP: topUpMop,
      DOLOMIT: topUpDolomit,
    },
    topUpSacks: {
      UREA: topUpUrea > 0 ? Math.ceil(topUpUrea / 50) : 0,
      RP: topUpRp > 0 ? Math.ceil(topUpRp / 50) : 0,
      MOP: topUpMop > 0 ? Math.ceil(topUpMop / 50) : 0,
      DOLOMIT: topUpDolomit > 0 ? Math.ceil(topUpDolomit / 50) : 0,
    },
  };
}
