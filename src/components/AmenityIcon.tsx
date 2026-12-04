/** Picks an icon from the amenity name (works for any name a landlord types). */

import {
  Wifi, AirVent, Fan, Tv, CookingPot, Refrigerator, WashingMachine, Shirt, Car, Waves, Dumbbell, ShieldCheck,
  Cctv, AlarmSmoke, FireExtinguisher, BriefcaseMedical, Flame, Laptop, Microwave, GlassWater, BookOpen, Wind,
  Package, Bath, UtensilsCrossed, Check, type LucideIcon,
} from 'lucide-react';

const RULES: [RegExp, LucideIcon][] = [
  [/wi-?fi|internet/i, Wifi],
  [/air.?con|aircond/i, AirVent],
  [/fan/i, Fan],
  [/\btv\b|television/i, Tv],
  [/fridge|refrigerator/i, Refrigerator],
  [/microwave/i, Microwave],
  [/rice cooker|cooking|kitchen/i, CookingPot],
  [/dish|cutlery|dining/i, UtensilsCrossed],
  [/washer|washing|laundry/i, WashingMachine],
  [/hair dryer/i, Wind],
  [/dryer/i, WashingMachine],
  [/iron/i, Shirt],
  [/parking|car/i, Car],
  [/pool|swim/i, Waves],
  [/gym|exercise|fitness/i, Dumbbell],
  [/camera|cctv/i, Cctv],
  [/guard|security/i, ShieldCheck],
  [/smoke/i, AlarmSmoke],
  [/extinguisher/i, FireExtinguisher],
  [/first aid/i, BriefcaseMedical],
  [/hot water|heater/i, Flame],
  [/workspace|desk|office/i, Laptop],
  [/water filter|water/i, GlassWater],
  [/book|reading/i, BookOpen],
  [/bath|shower|bidet/i, Bath],
  [/essential/i, Package],
];

export default function AmenityIcon({ name, size = 18, className = 'text-blue-600' }: { name: string; size?: number; className?: string }) {
  const Icon = RULES.find(([re]) => re.test(name))?.[1] ?? Check;
  return <Icon size={size} className={`shrink-0 ${className}`} aria-hidden />;
}
