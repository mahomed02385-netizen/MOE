import { useCallback, useEffect, useState } from 'react';
import rbWayfarerTuxImg from '../assets/images/moe_rb_wayfarer_tux_1798882771215.jpg';
import rbAviatorLeatherImg from '../assets/images/moe_rb_aviator_leather_1798882771380.jpg';
import rbClubmasterBomberImg from '../assets/images/moe_rb_clubmaster_bomber_1798882773443.jpg';
import rbCaravanTechImg from '../assets/images/moe_rb_caravan_tech_1798882775362.jpg';
import rbRoundCashmereImg from '../assets/images/moe_rb_round_cashmere_1798882774734.jpg';
import rbJustinOvercoatImg from '../assets/images/moe_rb_justin_overcoat_1798882777967.jpg';
import poseWaveImg from '../assets/images/moe_pose_wave_1798881817263.jpg';
import poseThinkingImg from '../assets/images/moe_pose_thinking_1798881818770.jpg';
import poseThumbsUpImg from '../assets/images/moe_pose_thumbsup_1798881818195.jpg';
import poseGlassesImg from '../assets/images/moe_pose_glasses_1798881820666.jpg';
import posePeaceImg from '../assets/images/moe_pose_peace_1798881818939.jpg';

export type MoePoseId = 'outfit' | 'wave' | 'thinking' | 'glasses' | 'thumbsup' | 'peace';

export interface MoePoseOption {
  id: MoePoseId;
  label: string;
  caption: string;
  src: string | null;
}

export const MOE_POSES: MoePoseOption[] = [
  { id: 'outfit', label: 'Daily Drip', caption: '365-day couture look', src: null },
  { id: 'wave', label: 'Wave', caption: 'Saying hello', src: poseWaveImg },
  { id: 'glasses', label: 'Adjust', caption: 'Sharp & focused', src: poseGlassesImg },
  { id: 'thumbsup', label: 'Thumbs Up', caption: 'Consider it done, sir', src: poseThumbsUpImg },
  { id: 'thinking', label: 'Thinking', caption: 'Analyzing options', src: poseThinkingImg },
  { id: 'peace', label: 'Peace & Wink', caption: 'Effortless control', src: posePeaceImg },
];

export const SPONTANEOUS_POSES: MoePoseId[] = ['glasses', 'wave', 'thumbsup', 'peace', 'thinking'];

export function getMoePoseSrc(pose: MoePoseId, outfitSrc: string): string {
  if (pose === 'outfit') return outfitSrc;
  const found = MOE_POSES.find((p) => p.id === pose);
  return found?.src || outfitSrc;
}

export type RayBanModelId = 'wayfarer' | 'aviator' | 'clubmaster' | 'caravan' | 'round' | 'justin';

export interface RayBanSilhouette {
  id: RayBanModelId;
  modelName: string;
  shortName: string;
  code: string;
  garmentBase: string;
  vibeTag: string;
  keywords: string[];
  src: string;
}

export const RAY_BAN_SILHOUETTES: RayBanSilhouette[] = [
  {
    id: 'wayfarer',
    modelName: 'Ray-Ban Original Wayfarer Classic',
    shortName: 'Wayfarer',
    code: 'RB2140',
    garmentBase: 'Peak-Lapel Tuxedo & Cashmere Turtleneck',
    vibeTag: 'Black-Tie Executive',
    keywords: ['wayfarer', 'rb2140', 'tux', 'tuxedo', 'black tie', 'formal'],
    src: rbWayfarerTuxImg,
  },
  {
    id: 'aviator',
    modelName: 'Ray-Ban Aviator Classic Gold G-15',
    shortName: 'Aviator',
    code: 'RB3025',
    garmentBase: 'Embossed Damier Calfskin Blouson',
    vibeTag: 'Maison Atelier',
    keywords: ['aviator', 'rb3025', 'gold aviator', 'leather', 'blouson'],
    src: rbAviatorLeatherImg,
  },
  {
    id: 'clubmaster',
    modelName: 'Ray-Ban Clubmaster Classic',
    shortName: 'Clubmaster',
    code: 'RB3016',
    garmentBase: 'Heritage Ribbed Satin-Leather Bomber',
    vibeTag: 'Italian Heritage',
    keywords: ['clubmaster', 'rb3016', 'browline', 'bomber', 'tortoise'],
    src: rbClubmasterBomberImg,
  },
  {
    id: 'caravan',
    modelName: 'Ray-Ban Caravan Square Gold',
    shortName: 'Caravan',
    code: 'RB3136',
    garmentBase: 'Milanese Tech-Nylon Zip Overshirt',
    vibeTag: 'Milanese Tech Luxury',
    keywords: ['caravan', 'rb3136', 'square gold', 'nylon', 'overshirt', 'tech'],
    src: rbCaravanTechImg,
  },
  {
    id: 'round',
    modelName: 'Ray-Ban Round Metal Gold',
    shortName: 'Round Metal',
    code: 'RB3447',
    garmentBase: 'Parisian Woven Jacquard Cashmere Knit',
    vibeTag: 'Parisian Couture',
    keywords: ['round', 'round metal', 'rb3447', 'cashmere', 'knit', 'jacquard'],
    src: rbRoundCashmereImg,
  },
  {
    id: 'justin',
    modelName: 'Ray-Ban Justin Matte Black',
    shortName: 'Justin',
    code: 'RB4165',
    garmentBase: 'Sculpted Architectural Overcoat & Hoodie',
    vibeTag: 'Haute Streetwear',
    keywords: ['justin', 'rb4165', 'matte black', 'overcoat', 'hoodie', 'streetwear'],
    src: rbJustinOvercoatImg,
  },
];

interface LuxuryHouseSpec {
  name: string;
  city: string;
  signaturePiece: string;
  keywords: string[];
}

export const LUXURY_HOUSES: LuxuryHouseSpec[] = [
  { name: 'Tom Ford', city: 'Savile Row', signaturePiece: 'Velvet Tailoring', keywords: ['tom ford', 'tomford'] },
  { name: 'Louis Vuitton', city: 'Paris', signaturePiece: 'Damier Atelier', keywords: ['louis vuitton', 'vuitton', 'lv'] },
  { name: 'Dior', city: 'Paris', signaturePiece: 'Oblique Couture', keywords: ['dior', 'christian dior'] },
  { name: 'Prada', city: 'Milan', signaturePiece: 'Re-Nylon Architecture', keywords: ['prada'] },
  { name: 'Gucci', city: 'Florence', signaturePiece: 'Heritage Stripe', keywords: ['gucci'] },
  { name: 'Balenciaga', city: 'Paris', signaturePiece: 'Sculpted Noir', keywords: ['balenciaga'] },
  { name: 'Hermès', city: 'Paris', signaturePiece: 'Faubourg Cashmere', keywords: ['hermes', 'hermès'] },
  { name: 'Saint Laurent', city: 'Paris', signaturePiece: 'Rive Gauche Cut', keywords: ['saint laurent', 'ysl'] },
  { name: 'Loro Piana', city: 'Quarona', signaturePiece: 'Vicuña Reserve', keywords: ['loro piana', 'loropiana'] },
  { name: 'Brunello Cucinelli', city: 'Solomeo', signaturePiece: 'Sartorial Solomeo', keywords: ['brunello', 'cucinelli'] },
  { name: 'Bottega Veneta', city: 'Vicenza', signaturePiece: 'Intrecciato Craft', keywords: ['bottega', 'bottega veneta'] },
  { name: 'Givenchy', city: 'Paris', signaturePiece: 'Avenue George V', keywords: ['givenchy'] },
  { name: 'Fendi', city: 'Rome', signaturePiece: 'Palazzo Roma', keywords: ['fendi'] },
  { name: 'Versace', city: 'Milan', signaturePiece: 'Medusa Atelier', keywords: ['versace'] },
  { name: 'Burberry', city: 'London', signaturePiece: 'Mayfair Heritage', keywords: ['burberry'] },
  { name: 'Valentino', city: 'Rome', signaturePiece: 'Garavani Capsule', keywords: ['valentino'] },
  { name: 'Moncler', city: 'Milan', signaturePiece: 'Genius Alpine', keywords: ['moncler'] },
  { name: 'Amiri', city: 'Beverly Hills', signaturePiece: 'Sunset Atelier', keywords: ['amiri'] },
  { name: 'Fear of God', city: 'Los Angeles', signaturePiece: 'Eternal Collection', keywords: ['fear of god', 'fog'] },
  { name: 'Zegna', city: 'Trivero', signaturePiece: 'Oasi Cashmere', keywords: ['zegna', 'ermenegildo'] },
  { name: 'Off-White', city: 'Milan', signaturePiece: 'Atelier Capsule', keywords: ['off-white', 'off white'] },
  { name: 'Celine', city: 'Paris', signaturePiece: 'Triomphe Tailored', keywords: ['celine'] },
  { name: 'Alexander McQueen', city: 'London', signaturePiece: 'Savile Sculpture', keywords: ['mcqueen', 'alexander mcqueen'] },
  { name: 'Chrome Hearts', city: 'Hollywood', signaturePiece: 'Sterling Leather', keywords: ['chrome hearts'] },
];

export const FEATURED_BRAND_NAMES = [
  'Tom Ford',
  'Louis Vuitton',
  'Dior',
  'Prada',
  'Gucci',
  'Balenciaga',
  'Hermès',
  'Saint Laurent',
  'Loro Piana',
  'Bottega Veneta',
  'Versace',
  'Moncler',
];

interface RunwayColorway {
  name: string;
  rgb: [number, number, number];
  strength: number;
  sheen: number;
  accentHex: string;
  finish: string;
}

// 61 prime-count seasonal runway colorways (coprime with 6 Ray-Ban silhouettes => 366 unique combinations >= 365 days!)
const RUNWAY_COLORWAYS: RunwayColorway[] = [
  { name: 'Obsidian Noir', rgb: [0.16, 0.17, 0.21], strength: 0.08, sheen: 0.16, accentHex: '#D4AF37', finish: 'Matte Silk-Wool' },
  { name: 'Savile Midnight', rgb: [0.16, 0.28, 0.56], strength: 0.44, sheen: 0.20, accentHex: '#5AC8FA', finish: 'Brushed Cashmere' },
  { name: 'Bordeaux Velvet', rgb: [0.58, 0.14, 0.22], strength: 0.48, sheen: 0.26, accentHex: '#FF6961', finish: 'Crushed Silk Velvet' },
  { name: 'Emerald Atelier', rgb: [0.10, 0.44, 0.30], strength: 0.46, sheen: 0.24, accentHex: '#30D158', finish: 'Luminous Jacquard' },
  { name: 'Vicuña Camel', rgb: [0.76, 0.56, 0.34], strength: 0.42, sheen: 0.16, accentHex: '#E0B070', finish: 'Double-Faced Vicuña' },
  { name: 'Espresso Calfskin', rgb: [0.46, 0.28, 0.18], strength: 0.36, sheen: 0.22, accentHex: '#B68D5C', finish: 'Full-Grain Leather' },
  { name: 'Royal Cobalt', rgb: [0.16, 0.38, 0.78], strength: 0.46, sheen: 0.22, accentHex: '#0A84FF', finish: 'Technical Twill' },
  { name: 'Champagne Gold', rgb: [0.80, 0.68, 0.42], strength: 0.40, sheen: 0.28, accentHex: '#FFD60A', finish: 'Metallic Silk Blend' },
  { name: 'Graphite Slate', rgb: [0.42, 0.45, 0.52], strength: 0.34, sheen: 0.18, accentHex: '#AEAEB2', finish: 'Merino Flannel' },
  { name: 'Imperial Plum', rgb: [0.44, 0.18, 0.52], strength: 0.46, sheen: 0.25, accentHex: '#BF5AF2', finish: 'Satin-Weave Wool' },
  { name: 'Tuscan Olive', rgb: [0.34, 0.44, 0.24], strength: 0.44, sheen: 0.18, accentHex: '#89B85B', finish: 'Waxed Gabardine' },
  { name: 'Monaco Ivory', rgb: [0.84, 0.82, 0.76], strength: 0.38, sheen: 0.20, accentHex: '#F2EFE9', finish: 'Loro Cashmere' },
  { name: 'Crimson Runway', rgb: [0.72, 0.16, 0.18], strength: 0.48, sheen: 0.24, accentHex: '#FF453A', finish: 'Garavani Wool' },
  { name: 'Deep Petrol', rgb: [0.10, 0.40, 0.48], strength: 0.46, sheen: 0.24, accentHex: '#64D2FF', finish: 'Tech Re-Nylon' },
  { name: 'Cognac Saddle', rgb: [0.68, 0.38, 0.18], strength: 0.44, sheen: 0.22, accentHex: '#D98245', finish: 'Saddle Calfskin' },
  { name: 'Titanium Mist', rgb: [0.62, 0.68, 0.76], strength: 0.38, sheen: 0.26, accentHex: '#C7D3E3', finish: 'Brushed Mohair' },
  { name: 'Amalfi Azure', rgb: [0.20, 0.56, 0.84], strength: 0.44, sheen: 0.22, accentHex: '#5AC8FA', finish: 'Linen-Silk Twill' },
  { name: 'Oxblood Noir', rgb: [0.46, 0.12, 0.16], strength: 0.46, sheen: 0.24, accentHex: '#CC3B48', finish: 'Glazed Lambskin' },
  { name: 'Pine Cypress', rgb: [0.14, 0.36, 0.24], strength: 0.44, sheen: 0.20, accentHex: '#34C759', finish: 'Alpine Cashmere' },
  { name: 'Bronze Monogram', rgb: [0.62, 0.46, 0.28], strength: 0.42, sheen: 0.26, accentHex: '#C89B65', finish: 'Embossed Jacquard' },
  { name: 'Indigo Selvedge', rgb: [0.18, 0.28, 0.52], strength: 0.44, sheen: 0.18, accentHex: '#4E7CE6', finish: 'Japanese Loom Wool' },
  { name: 'Saffron Ochre', rgb: [0.80, 0.54, 0.16], strength: 0.42, sheen: 0.22, accentHex: '#FF9F0A', finish: 'Raw Silk Blend' },
  { name: 'Sterling Pewter', rgb: [0.50, 0.52, 0.56], strength: 0.36, sheen: 0.24, accentHex: '#B8BDC7', finish: 'Metallic Knit' },
  { name: 'Mulberry Dusk', rgb: [0.54, 0.20, 0.40], strength: 0.46, sheen: 0.24, accentHex: '#E060A0', finish: 'Velvet Jacquard' },
  { name: 'Glacial Teal', rgb: [0.14, 0.52, 0.56], strength: 0.44, sheen: 0.22, accentHex: '#40C8E0', finish: 'Technical Ripstop' },
  { name: 'Sandstone Dune', rgb: [0.76, 0.68, 0.54], strength: 0.38, sheen: 0.16, accentHex: '#E0CFA9', finish: 'Unlined Cashmere' },
  { name: 'Sapphire Velvet', rgb: [0.14, 0.24, 0.68], strength: 0.48, sheen: 0.28, accentHex: '#3A7BFF', finish: 'Evening Velvet' },
  { name: 'Burgundy Wine', rgb: [0.52, 0.14, 0.26], strength: 0.46, sheen: 0.22, accentHex: '#D6456B', finish: 'Heavyweight Melton' },
  { name: 'Jade Imperial', rgb: [0.16, 0.50, 0.38], strength: 0.44, sheen: 0.22, accentHex: '#3AD19B', finish: 'Silk-Cotton Poplin' },
  { name: 'Terracotta Clay', rgb: [0.72, 0.34, 0.22], strength: 0.44, sheen: 0.18, accentHex: '#E67350', finish: 'Suede Nubuck' },
  { name: 'Carbon Stealth', rgb: [0.22, 0.24, 0.28], strength: 0.18, sheen: 0.24, accentHex: '#8E8E93', finish: 'Bonded Neoprene' },
  { name: 'Nordic Ice', rgb: [0.58, 0.74, 0.88], strength: 0.40, sheen: 0.22, accentHex: '#9CD2FF', finish: 'Fine-Gauge Knit' },
  { name: 'Mahogany Club', rgb: [0.48, 0.20, 0.16], strength: 0.44, sheen: 0.22, accentHex: '#B85344', finish: 'Cordovan Leather' },
  { name: 'Moss Highland', rgb: [0.28, 0.42, 0.28], strength: 0.44, sheen: 0.18, accentHex: '#6AB56A', finish: 'Scottish Tweed' },
  { name: 'Amethyst Night', rgb: [0.38, 0.22, 0.62], strength: 0.46, sheen: 0.26, accentHex: '#9E70FF', finish: 'Silk Brocade' },
  { name: 'Platinum Ash', rgb: [0.70, 0.72, 0.76], strength: 0.36, sheen: 0.22, accentHex: '#D8DCE3', finish: 'Virgin Wool' },
  { name: 'Aegean Marine', rgb: [0.12, 0.34, 0.54], strength: 0.46, sheen: 0.22, accentHex: '#3EA2E8', finish: 'Double-Breasted Serge' },
  { name: 'Amber Bourbon', rgb: [0.74, 0.44, 0.16], strength: 0.44, sheen: 0.24, accentHex: '#F09A3E', finish: 'Burnished Calfskin' },
  { name: 'Onyx Lacquer', rgb: [0.18, 0.19, 0.24], strength: 0.14, sheen: 0.30, accentHex: '#E5E5EA', finish: 'Lacquered Nylon' },
  { name: 'Rosewood Couture', rgb: [0.60, 0.26, 0.32], strength: 0.44, sheen: 0.22, accentHex: '#E07589', finish: 'Cashmere Twill' },
  { name: 'Cobalt Electric', rgb: [0.18, 0.44, 0.86], strength: 0.46, sheen: 0.24, accentHex: '#389BFF', finish: 'Atelier Technical' },
  { name: 'Truffle Taupe', rgb: [0.54, 0.46, 0.38], strength: 0.38, sheen: 0.18, accentHex: '#B8A088', finish: 'Baby Alpaca' },
  { name: 'Spruce Forest', rgb: [0.12, 0.38, 0.30], strength: 0.46, sheen: 0.22, accentHex: '#2FC48D', finish: 'Velvet-Trim Wool' },
  { name: 'Garnet Royal', rgb: [0.64, 0.14, 0.22], strength: 0.48, sheen: 0.26, accentHex: '#F24461', finish: 'Silk Satin' },
  { name: 'Storm Blue', rgb: [0.30, 0.42, 0.56], strength: 0.42, sheen: 0.20, accentHex: '#7DA8D6', finish: 'Storm System Wool' },
  { name: 'Gilded Brass', rgb: [0.74, 0.58, 0.26], strength: 0.42, sheen: 0.28, accentHex: '#E8BD5A', finish: 'Lurex Jacquard' },
  { name: 'Charcoal Flannel', rgb: [0.34, 0.36, 0.40], strength: 0.26, sheen: 0.16, accentHex: '#989EA8', finish: 'Super 180s Wool' },
  { name: 'Cassis Noir', rgb: [0.42, 0.14, 0.36], strength: 0.46, sheen: 0.24, accentHex: '#C44EA8', finish: 'Plush Mohair' },
  { name: 'Riviera Cyan', rgb: [0.18, 0.58, 0.72], strength: 0.44, sheen: 0.22, accentHex: '#4FD1F0', finish: 'Silk Gabardine' },
  { name: 'Chestnut Bridle', rgb: [0.56, 0.30, 0.18], strength: 0.42, sheen: 0.22, accentHex: '#C7754C', finish: 'Bridle Leather' },
  { name: 'Sage Milan', rgb: [0.44, 0.54, 0.44], strength: 0.40, sheen: 0.18, accentHex: '#9AC29A', finish: 'Brushed Cotton' },
  { name: 'Velvet Indigo', rgb: [0.22, 0.20, 0.58], strength: 0.48, sheen: 0.26, accentHex: '#6A63F2', finish: 'Silk-Blend Velvet' },
  { name: 'Copper Forge', rgb: [0.70, 0.38, 0.24], strength: 0.44, sheen: 0.26, accentHex: '#E88358', finish: 'Burnished Suede' },
  { name: 'Arctic Pearl', rgb: [0.76, 0.80, 0.86], strength: 0.38, sheen: 0.24, accentHex: '#E3ECFA', finish: 'Double Cashmere' },
  { name: 'Claret Reserve', rgb: [0.54, 0.16, 0.20], strength: 0.46, sheen: 0.22, accentHex: '#DB4857', finish: 'Savile Barathea' },
  { name: 'Lagoon Deep', rgb: [0.10, 0.46, 0.50], strength: 0.46, sheen: 0.24, accentHex: '#35C8D4', finish: 'Technical Twill' },
  { name: 'Oatmeal Bouclé', rgb: [0.78, 0.72, 0.62], strength: 0.38, sheen: 0.16, accentHex: '#E6D8C3', finish: 'Parisian Bouclé' },
  { name: 'Steel Ultramarine', rgb: [0.22, 0.34, 0.64], strength: 0.46, sheen: 0.22, accentHex: '#5A85ED', finish: 'Tailored Worsted' },
  { name: 'Malachite Lux', rgb: [0.12, 0.48, 0.34], strength: 0.46, sheen: 0.26, accentHex: '#32D492', finish: 'Satin-Trim Wool' },
  { name: 'Sienna Sunset', rgb: [0.74, 0.36, 0.18], strength: 0.44, sheen: 0.20, accentHex: '#F0824A', finish: 'Nappa Leather' },
  { name: 'Nocturne Violet', rgb: [0.34, 0.18, 0.54], strength: 0.46, sheen: 0.25, accentHex: '#9C61E6', finish: 'Evening Jacquard' },
];

export interface MoeOutfitDay {
  dayOfYear: number; // 1..365
  dateLabel: string; // e.g., "Jan 2"
  season: string;
  dayIndex: number; // 0..6 (Sun..Sat)
  shortDay: string;
  dayLabel: string;
  brandHouse: string;
  outfitName: string;
  colorwayName: string;
  rayBanId: RayBanModelId;
  rayBanModel: string;
  rayBanCode: string;
  eyewearLabel: string;
  wearingShades: boolean; // Always true — Ray-Ban Exclusive
  garmentDetail: string;
  fabricNote: string;
  vibeTag: string;
  accentHex: string;
  garmentTint: [number, number, number];
  garmentTintStrength: number;
  garmentSheen: number;
  greetingLine: string;
  keywords: string[];
  src: string;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function getDayOfYear(date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = date.getTime() - start.getTime();
  const day = Math.floor(diff / 86_400_000) + 1;
  return Math.max(1, Math.min(365, day));
}

export function normalizeDayOfYear(day: number): number {
  const safe = Math.floor(Number.isFinite(day) ? day : 1);
  return (((safe - 1) % 365) + 365) % 365 + 1;
}

export function getDateForDayOfYear(dayOfYear: number, year = new Date().getFullYear()): Date {
  const safe = normalizeDayOfYear(dayOfYear);
  const d = new Date(year, 0, 1);
  d.setDate(safe);
  return d;
}

function getSeasonLabel(dayOfYear: number): string {
  if (dayOfYear <= 79 || dayOfYear >= 355) return 'Winter Capsule';
  if (dayOfYear <= 171) return 'Spring Runway';
  if (dayOfYear <= 265) return 'Summer Resort';
  return 'Autumn Atelier';
}

export function getMoeOutfitForDayOfYear(dayOfYear: number): MoeOutfitDay {
  const safeDay = normalizeDayOfYear(dayOfYear);
  const zeroBased = safeDay - 1;

  // Coprime strides guarantee 365/365 unique (Ray-Ban silhouette + runway colorway + fashion house) pairings
  const silhouette = RAY_BAN_SILHOUETTES[zeroBased % RAY_BAN_SILHOUETTES.length];
  const colorway = RUNWAY_COLORWAYS[(zeroBased * 11) % RUNWAY_COLORWAYS.length];
  const house = LUXURY_HOUSES[(zeroBased * 7) % LUXURY_HOUSES.length];

  const dateObj = getDateForDayOfYear(safeDay);
  const dateLabel = `${MONTH_NAMES[dateObj.getMonth()]} ${dateObj.getDate()}`;
  const dayIndex = dateObj.getDay();
  const season = getSeasonLabel(safeDay);

  const outfitName = `${house.name} ${colorway.name}`;
  const garmentDetail = `${house.name} ${house.signaturePiece} — ${colorway.name} ${colorway.finish} (${silhouette.garmentBase})`;
  const fabricNote = `Day ${safeDay} of 365 · ${house.city} ${season}: ${colorway.name} ${colorway.finish.toLowerCase()} paired exclusively with ${silhouette.modelName} (${silhouette.code}).`;
  const greetingLine = `Day ${safeDay} of 365 — wearing ${house.name} ${colorway.name} with ${silhouette.modelName}.`;

  return {
    dayOfYear: safeDay,
    dateLabel,
    season,
    dayIndex,
    shortDay: DAY_SHORT[dayIndex],
    dayLabel: `${DAY_FULL[dayIndex]} · ${dateLabel}`,
    brandHouse: house.name,
    outfitName,
    colorwayName: colorway.name,
    rayBanId: silhouette.id,
    rayBanModel: silhouette.modelName,
    rayBanCode: silhouette.code,
    eyewearLabel: `${silhouette.modelName} (${silhouette.code})`,
    wearingShades: true,
    garmentDetail,
    fabricNote,
    vibeTag: `${house.city} · ${silhouette.vibeTag}`,
    accentHex: colorway.accentHex,
    garmentTint: colorway.rgb,
    garmentTintStrength: colorway.strength,
    garmentSheen: colorway.sheen,
    greetingLine,
    keywords: [
      ...house.keywords,
      ...silhouette.keywords,
      colorway.name.toLowerCase(),
      `day ${safeDay}`,
      'ray ban',
      'ray-ban',
      'rayban',
    ],
    src: silhouette.src,
  };
}

// Backwards-compatible 7-day rolling preview (current week's 7 unique luxury looks)
export function getCurrentWeekOutfits(now = new Date()): MoeOutfitDay[] {
  const todayDoy = getDayOfYear(now);
  const dow = now.getDay();
  const sundayDoy = todayDoy - dow;
  return Array.from({ length: 7 }, (_, i) => getMoeOutfitForDayOfYear(sundayDoy + i));
}

export const MOE_WARDROBE: MoeOutfitDay[] = getCurrentWeekOutfits();

const WARDROBE_PREF_KEY = 'moe_wardrobe_365_pref_v2';
const WARDROBE_EVENT = 'moe-wardrobe-updated';

interface WardrobePref {
  autoDaily: boolean;
  overrideDayOfYear: number | null;
}

function readWardrobePref(): WardrobePref {
  try {
    const raw = localStorage.getItem(WARDROBE_PREF_KEY);
    if (!raw) return { autoDaily: true, overrideDayOfYear: null };
    const parsed = JSON.parse(raw) as Partial<WardrobePref>;
    const doy =
      typeof parsed.overrideDayOfYear === 'number' &&
      parsed.overrideDayOfYear >= 1 &&
      parsed.overrideDayOfYear <= 365
        ? Math.floor(parsed.overrideDayOfYear)
        : null;
    return {
      autoDaily: parsed.autoDaily !== false,
      overrideDayOfYear: doy,
    };
  } catch {
    return { autoDaily: true, overrideDayOfYear: null };
  }
}

function saveWardrobePref(pref: WardrobePref) {
  try {
    localStorage.setItem(WARDROBE_PREF_KEY, JSON.stringify(pref));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(WARDROBE_EVENT));
}

export function setMoeDayOfYearGlobal(dayOfYear: number, forceOverride = false) {
  const safeDay = normalizeDayOfYear(dayOfYear);
  const isToday = safeDay === getDayOfYear();
  saveWardrobePref({
    autoDaily: !forceOverride && isToday,
    overrideDayOfYear: !forceOverride && isToday ? null : safeDay,
  });
}

// Backwards-compatible helper (maps weekday 0..6 onto this week's calendar day)
export function setMoeWardrobeDayGlobal(dayIndex: number, forceOverride = false) {
  const now = new Date();
  const todayDoy = getDayOfYear(now);
  const safeIdx = ((dayIndex % 7) + 7) % 7;
  const targetDoy = normalizeDayOfYear(todayDoy - now.getDay() + safeIdx);
  setMoeDayOfYearGlobal(targetDoy, forceOverride);
}

export function getTodayDayIndex(now = new Date()): number {
  return now.getDay();
}

export function getActiveDayOfYear(): number {
  const pref = readWardrobePref();
  return !pref.autoDaily && pref.overrideDayOfYear !== null
    ? pref.overrideDayOfYear
    : getDayOfYear();
}

export function getActiveMoeOutfit(): MoeOutfitDay {
  return getMoeOutfitForDayOfYear(getActiveDayOfYear());
}

export function findDayForBrandHouse(brandQuery: string, avoidDay?: number): MoeOutfitDay | null {
  const q = brandQuery.toLowerCase();
  const houseIdx = LUXURY_HOUSES.findIndex(
    (h) => h.name.toLowerCase() === q || h.keywords.some((kw) => q.includes(kw))
  );
  if (houseIdx < 0) return null;

  const start = avoidDay ? normalizeDayOfYear(avoidDay + 1) : getActiveDayOfYear();
  for (let offset = 0; offset < 365; offset++) {
    const candidateDay = normalizeDayOfYear(start + offset);
    if (candidateDay === avoidDay) continue;
    const outfit = getMoeOutfitForDayOfYear(candidateDay);
    if (outfit.brandHouse === LUXURY_HOUSES[houseIdx].name) {
      return outfit;
    }
  }
  return null;
}

export function findDayForRayBanModel(rayBanId: RayBanModelId, avoidDay?: number): MoeOutfitDay {
  const start = avoidDay ? normalizeDayOfYear(avoidDay + 1) : getActiveDayOfYear();
  for (let offset = 0; offset < 365; offset++) {
    const candidateDay = normalizeDayOfYear(start + offset);
    if (candidateDay === avoidDay) continue;
    const outfit = getMoeOutfitForDayOfYear(candidateDay);
    if (outfit.rayBanId === rayBanId) {
      return outfit;
    }
  }
  return getMoeOutfitForDayOfYear(1);
}

export function findLuxuryOutfitByQuery(query: string): MoeOutfitDay | null {
  const q = query.toLowerCase().trim();
  const currentDay = getActiveDayOfYear();

  // 1. Explicit Day of Year ("day 240", "day #12", "outfit 88")
  const dayNumMatch = q.match(/\b(?:day|outfit|look)\s*#?\s*(\d{1,3})\b/i);
  if (dayNumMatch) {
    const parsed = Number(dayNumMatch[1]);
    if (parsed >= 1 && parsed <= 365) {
      return getMoeOutfitForDayOfYear(parsed);
    }
  }

  // 2. Step / Random / Today commands
  if (/\b(next outfit|next look|next day|tomorrow'?s outfit|change outfit|switch outfit|new outfit)\b/i.test(q)) {
    return getMoeOutfitForDayOfYear(currentDay + 1);
  }
  if (/\b(previous outfit|prev outfit|yesterday'?s outfit|last outfit)\b/i.test(q)) {
    return getMoeOutfitForDayOfYear(currentDay - 1);
  }
  if (/\b(today'?s outfit|auto outfit|back to today)\b/i.test(q)) {
    return getMoeOutfitForDayOfYear(getDayOfYear());
  }
  if (/\b(random|surprise|spin|shuffle)\b/i.test(q)) {
    let pick = Math.floor(Math.random() * 365) + 1;
    if (pick === currentDay) pick = normalizeDayOfYear(pick + 17);
    return getMoeOutfitForDayOfYear(pick);
  }

  // 3. Specific Ray-Ban model request (Wayfarer, Aviator, Clubmaster, Caravan, Round, Justin)
  for (const rb of RAY_BAN_SILHOUETTES) {
    if (rb.keywords.some((kw) => q.includes(kw))) {
      return findDayForRayBanModel(rb.id, currentDay);
    }
  }

  // 4. Specific Luxury Fashion House request (24 houses)
  const brandMatch = findDayForBrandHouse(q, currentDay);
  if (brandMatch) return brandMatch;

  // 5. Generic Ray-Ban / Shades / Luxury Drip request -> advance to next Ray-Ban look
  if (/\b(ray[\s-]?ban|shades|sunglasses|luxury|designer|drip|couture)\b/i.test(q)) {
    return getMoeOutfitForDayOfYear(currentDay + 1);
  }

  return null;
}

export interface TimeOfDayStudioMood {
  label: string;
  rimRgb: [number, number, number];
}

export function getTimeOfDayStudioMood(now = new Date()): TimeOfDayStudioMood {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) {
    return { label: 'Morning Studio', rimRgb: [0.68, 0.88, 1.0] };
  }
  if (hour >= 12 && hour < 17) {
    return { label: 'Daylight Studio', rimRgb: [0.35, 0.78, 0.98] };
  }
  if (hour >= 17 && hour < 21) {
    return { label: 'Golden Hour', rimRgb: [1.0, 0.74, 0.44] };
  }
  return { label: 'Midnight Lounge', rimRgb: [0.44, 0.68, 1.0] };
}

export function useMoeWardrobe() {
  const [pref, setPref] = useState<WardrobePref>(() => readWardrobePref());
  const [todayDayOfYear, setTodayDayOfYear] = useState<number>(() => getDayOfYear());

  useEffect(() => {
    const sync = () => {
      setPref(readWardrobePref());
      setTodayDayOfYear(getDayOfYear());
    };
    window.addEventListener(WARDROBE_EVENT, sync);
    window.addEventListener('storage', sync);

    const interval = window.setInterval(() => {
      const nextDay = getDayOfYear();
      setTodayDayOfYear((prev) => (prev !== nextDay ? nextDay : prev));
    }, 60_000);

    return () => {
      window.removeEventListener(WARDROBE_EVENT, sync);
      window.removeEventListener('storage', sync);
      window.clearInterval(interval);
    };
  }, []);

  const setAutoDaily = useCallback((enabled: boolean) => {
    const current = readWardrobePref();
    saveWardrobePref({
      autoDaily: enabled,
      overrideDayOfYear: enabled ? null : current.overrideDayOfYear ?? getDayOfYear(),
    });
  }, []);

  const selectDayOfYear = useCallback((dayOfYear: number) => {
    setMoeDayOfYearGlobal(dayOfYear, false);
  }, []);

  const stepDay = useCallback((delta: number) => {
    const next = normalizeDayOfYear(getActiveDayOfYear() + delta);
    setMoeDayOfYearGlobal(next, true);
  }, []);

  const pickRandomDay = useCallback(() => {
    const current = getActiveDayOfYear();
    let next = Math.floor(Math.random() * 365) + 1;
    if (next === current) next = normalizeDayOfYear(next + 23);
    setMoeDayOfYearGlobal(next, true);
    return getMoeOutfitForDayOfYear(next);
  }, []);

  const selectByBrand = useCallback((brandName: string) => {
    const match = findDayForBrandHouse(brandName, getActiveDayOfYear());
    if (match) {
      setMoeDayOfYearGlobal(match.dayOfYear, true);
    }
    return match;
  }, []);

  const selectByRayBan = useCallback((rayBanId: RayBanModelId) => {
    const match = findDayForRayBanModel(rayBanId, getActiveDayOfYear());
    setMoeDayOfYearGlobal(match.dayOfYear, true);
    return match;
  }, []);

  const selectOutfitDay = useCallback((dayIndex: number) => {
    setMoeWardrobeDayGlobal(dayIndex, false);
  }, []);

  const activeDayOfYear =
    !pref.autoDaily && pref.overrideDayOfYear !== null ? pref.overrideDayOfYear : todayDayOfYear;
  const outfit = getMoeOutfitForDayOfYear(activeDayOfYear);
  const weekOutfits = getCurrentWeekOutfits();

  return {
    outfit,
    todayDayOfYear,
    activeDayOfYear,
    autoDaily: pref.autoDaily,
    rayBanSilhouettes: RAY_BAN_SILHOUETTES,
    featuredBrands: FEATURED_BRAND_NAMES,
    selectDayOfYear,
    stepDay,
    pickRandomDay,
    selectByBrand,
    selectByRayBan,
    setAutoDaily,
    // Backwards-compatible properties
    todayIndex: getTodayDayIndex(),
    activeDayIndex: outfit.dayIndex,
    allOutfits: weekOutfits,
    selectOutfitDay,
  };
}
