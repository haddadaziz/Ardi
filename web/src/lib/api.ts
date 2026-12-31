export type UserRole = "ADMIN" | "MANAGER" | "TECHNICIAN";

export type User = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  farmId: string | null;
  /** False until the link sent to this address is opened. */
  isEmailVerified: boolean;
  createdAt: string;
};

export type Region =
  | "TANGER_TETOUAN_AL_HOCEIMA"
  | "ORIENTAL"
  | "FES_MEKNES"
  | "RABAT_SALE_KENITRA"
  | "BENI_MELLAL_KHENIFRA"
  | "CASABLANCA_SETTAT"
  | "MARRAKECH_SAFI"
  | "DRAA_TAFILALET"
  | "SOUSS_MASSA"
  | "GUELMIM_OUED_NOUN"
  | "LAAYOUNE_SAKIA_EL_HAMRA"
  | "DAKHLA_OUED_ED_DAHAB";

export type FarmType = "INDIVIDUAL" | "COOPERATIVE";

export type Farm = {
  id: string;
  name: string;
  region: Region;
  type: FarmType;
  description: string | null;
  /** Given by the national identification of the farms. */
  nationalId: string | null;
  /** Empty until the manager draws it. */
  outline: Polygon | null;
  areaHectares: number | null;
};

export type Member = Pick<User, "id" | "fullName" | "email" | "role">;

export type Invitation = {
  id: string;
  email: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  expiresAt: string;
  /** Still pending, but too old to be accepted. */
  isExpired: boolean;
  /** Empty when no e-mail could be sent. */
  mailedAt: string | null;
};

export type ReceivedInvitation = {
  id: string;
  inviterName: string;
  expiresAt: string;
  farm: Pick<Farm, "name" | "region" | "type" | "description">;
};

/** Longitude, then latitude, as in GeoJSON. */
export type Position = [longitude: number, latitude: number];

export type Polygon = { type: "Polygon"; coordinates: [Position[]] };

export type SoilType = "TIRS" | "HAMRI" | "DEHS" | "RMEL" | "HARCH" | "BIAD";

export type IrrigationSystem = "DRIP" | "SPRINKLER" | "GRAVITY" | "RAINFED";

export type ActiveCrop = { code: string; sowingDate: string };

export type Season = {
  id: string;
  /** Such as "2026-2027". */
  season: string;
  code: string;
  sowingDate: string;
  /** Empty for the crop in place. */
  endDate: string | null;
};

export type RotationAlert = {
  kind: "SAME_CROP" | "SAME_FAMILY";
  /** Seasons in a row, the latest included. */
  seasons: number;
};

export type Suggestion = {
  code: string;
  reason: "FIXES_NITROGEN" | "USES_NITROGEN" | "OTHER_FAMILY";
};

export type NextCrops = {
  suggestions: Suggestion[];
  /** Every crop, with the alert it would raise. */
  crops: { code: string; alert: RotationAlert | null }[];
};

/** For the crop in place: good, to watch or to correct. */
export type SoilLevel = "GOOD" | "WATCH" | "POOR";

export type SalinityMethod = "SATURATED_PASTE" | "EXTRACT_1_5";

export type SoilMeasure = {
  name:
    | "PH"
    | "NITROGEN"
    | "PHOSPHORUS"
    | "POTASSIUM"
    | "ORGANIC_MATTER"
    | "SALINITY";
  value: number;
  /** The range that suits the crop. An empty bound does not matter. */
  min: number | null;
  max: number | null;
  status: "LOW" | "OK" | "HIGH" | null;
  level: SoilLevel | null;
};

export type SoilAdvice = {
  kind:
    | "LEACH_SALTS"
    | "TOLERANT_CROP"
    | "LIME"
    | "ACIDIFY"
    | "ORGANIC_MATTER"
    | "NITROGEN"
    | "PHOSPHORUS"
    | "POTASSIUM";
  /** Kilograms. */
  dosePerHectare: number | null;
  /** Kilograms for the whole parcel. */
  dose: number | null;
};

export type SoilAnalysis = {
  id: string;
  analysisDate: string;
  ph: number;
  nitrogenN: number;
  phosphorusP: number;
  potassiumK: number;
  organicMatter: number;
  salinityEC: number;
  salinityMethod: SalinityMethod;
  level: SoilLevel;
  measures: SoilMeasure[];
  advice: SoilAdvice[];
};

export type ParcelSoil = {
  /** The crop that the analyses are compared with. */
  crop: string | null;
  /** The latest first. */
  analyses: SoilAnalysis[];
};

export type Parcel = {
  id: string;
  name: string;
  polygon: Polygon;
  areaHectares: number;
  soilType: SoilType;
  irrigationSystem: IrrigationSystem;
  isArchived: boolean;
  crop: ActiveCrop | null;
  /** The latest first. */
  seasons: Season[];
  rotationAlert: RotationAlert | null;
  /** From the latest analysis. */
  soil: { analysisDate: string; level: SoilLevel; alerts: number } | null;
  /** From the diseases and the pests that last, the gravest first. */
  health: { level: SoilLevel; issues: string[] };
  /** The treatment that forbids a harvest today. */
  dar: Dar | null;
};

/** The pre-harvest interval of a treatment. */
export type Dar = {
  taskId: string;
  title: string;
  treatedOn: string;
  /** First day on which a harvest is allowed again. */
  endDate: string;
};

export type Severity = "LOW" | "MEDIUM" | "HIGH";

/** A disease or a pest seen on a parcel. */
export type CropIssue = {
  id: string;
  kind: "DISEASE" | "PEST";
  name: string;
  severity: Severity;
  observedOn: string;
  /** Empty while it lasts. */
  resolvedOn: string | null;
  notes: string | null;
  reportedBy: string | null;
};

export type Crop = {
  code: string;
  name: string;
  family: string;
  isPerennial: boolean;
};

export type BuildingType =
  "COWSHED" | "SHEEPFOLD" | "GOAT_SHED" | "POULTRY_HOUSE" | "OTHER";

export type Building = {
  id: string;
  name: string;
  type: BuildingType;
  longitude: number;
  latitude: number;
  capacity: number;
  /** Can be above the capacity. */
  headcount: number;
};

export type Species = "CATTLE" | "CAMEL" | "SHEEP" | "GOAT" | "POULTRY";

export type HerdTracking = "INDIVIDUAL" | "BATCH";

export type Grazing = {
  id: string;
  parcelId: string;
  startDate: string;
  /** Empty while the herd is there. */
  endDate: string | null;
};

export type Herd = {
  id: string;
  name: string;
  species: Species;
  tracking: HerdTracking;
  breed: string | null;
  origin: string | null;
  buildingId: string | null;
  headcount: number;
  /** Empty for a herd that never had animals. */
  arrivalDate: string | null;
  grazing: Grazing | null;
};

export type EntryType = "INITIAL" | "BIRTH" | "PURCHASE";

export type ExitType = "SALE" | "DEATH" | "SLAUGHTER";

export type Animal = {
  id: string;
  tagNumber: string;
  nationalId: string | null;
  name: string | null;
  breed: string | null;
  sex: "FEMALE" | "MALE";
  birthDate: string | null;
  motherId: string | null;
  motherTag: string | null;
  status: "ACTIVE" | ExitType;
  /** Changes with the photo. Empty without one. */
  photoAt: string | null;
};

export type HerdMovement = {
  id: string;
  type: EntryType | ExitType | "TRANSFER_IN" | "TRANSFER_OUT";
  date: string;
  /** Always positive: the type gives the direction. */
  quantity: number;
  /** Dirhams for all these animals. Empty for a technician. */
  amount: number | null;
  notes: string | null;
  animalId: string | null;
  animalTag: string | null;
  /** The other side of a transfer. */
  otherHerd: string | null;
};

export type HerdDetail = Herd & {
  /** Those that left stay. Empty for a batch. */
  animals: Animal[];
  /** The latest first. */
  movements: HerdMovement[];
  grazings: Grazing[];
};

/** The care whose withdrawal period runs. */
export type CareSummary = { taskId: string; title: string; treatedOn: string };

export type HerdWithdrawal = {
  product: "MEAT" | "MILK" | "EGG";
  /** First day on which it can be sold again. */
  endDate: string;
  care: CareSummary;
  /** Empty for a batch: all of it waits. */
  animals: {
    id: string;
    tagNumber: string;
    endDate: string;
    care: CareSummary;
  }[];
};

export type HerdHealth = {
  herdId: string;
  withdrawals: HerdWithdrawal[];
  /** The deaths of the last seven days, when they are abnormal. */
  mortality: { deaths: number; rate: number } | null;
  /** The diseases that last, the gravest first. */
  sick: string[];
  nextCare: Pick<Task, "id" | "title" | "scheduledDate"> | null;
};

export type AnimalDisease = Omit<CropIssue, "kind"> & {
  /** Empty when the whole herd is concerned. */
  animalId: string | null;
  animalTag: string | null;
};

export type HerdHealthDetail = HerdHealth & {
  /** Those that last, then the latest. */
  diseases: AnimalDisease[];
  /** Sold before the care was written down, during its withdrawal period. */
  brokenExits: (Pick<
    HerdMovement,
    "id" | "type" | "date" | "quantity" | "animalTag"
  > & { care: CareSummary; endDate: string })[];
};

export type StockCategory =
  "SEED" | "FERTILIZER" | "PHYTO" | "FEED" | "VETERINARY" | "OTHER";

export type StockUnit = "KG" | "LITER" | "BAG" | "UNIT";

export type HerdFeeding = {
  /** For the whole herd. Empty without a ration. */
  ration: {
    itemId: string;
    name: string;
    unit: StockUnit;
    quantityPerDay: number;
    inStock: number;
    /** For every herd that eats it. Empty when none has animals. */
    daysLeft: number | null;
    isArchived: boolean;
  }[];
  /** Last day that has its feed. */
  fedUntil: string | null;
  /** The costs are empty for a technician. */
  dailyCost: number | null;
  monthCost: number | null;
  /** The latest first. */
  distributions: {
    taskId: string;
    title: string;
    date: string;
    days: number;
    inputs: { name: string; unit: StockUnit; quantity: number }[];
    cost: number | null;
  }[];
};

export type Breeding = {
  id: string;
  herdId: string;
  /** Empty for a batch, like all that follows about the mother. */
  animalId: string | null;
  animalTag: string | null;
  animalName: string | null;
  type: "MATING" | "INSEMINATION";
  date: string;
  females: number;
  sire: string | null;
  notes: string | null;
  expectedOn: string;
  /** Gone: the mother left the farm before the birth. */
  status: "EXPECTED" | "BIRTH" | "FAILED" | "GONE";
  closedOn: string | null;
  born: number;
  young: { id: string; tagNumber: string; herdId: string }[];
};

export type AverageYield = { quantityPerDay: number; perAnimal: number };

export type ProductionDay = {
  date: string;
  /** Liters, or eggs with the broken ones. */
  quantity: number;
  /** Those that were milked, or the hens of the day. */
  animalCount: number;
  /** Liters for an animal, or the laying rate: 0.89 for 89 %. */
  perAnimal: number | null;
  brokenEggs: number | null;
  /** Given during a withdrawal period: it cannot be sold. */
  withheld: number;
  /** For the milk measured animal by animal. */
  animals: {
    animalId: string;
    tagNumber: string;
    quantity: number;
    isWithheld: boolean;
  }[];
};

export type HerdProduction = {
  type: "MILK" | "EGG";
  /** The latest first, 90 at most. */
  days: ProductionDay[];
  week: AverageYield | null;
  weekBefore: AverageYield | null;
};

export type HerdGrowth = {
  /** The latest first. */
  weighings: {
    id: string;
    date: string;
    /** Empty for a batch: the weight is an average. */
    animalId: string | null;
    animalTag: string | null;
    weightKg: number;
    animalCount: number;
    /** In grams, since the weighing before. */
    dailyGain: number | null;
  }[];
  /** Kilos of feed for a kilo gained, for a band of poultry. */
  conversion: {
    from: string;
    to: string;
    feedKg: number;
    ratio: number;
  } | null;
};

export type StockItem = {
  id: string;
  name: string;
  category: StockCategory;
  unit: StockUnit;
  quantity: number;
  /** Zero for no alert. */
  lowStockThreshold: number;
  status: "OK" | "LOW" | "OUT";
  isArchived: boolean;
  /** Average purchase price, in dirhams. The costs are empty for a technician. */
  unitCost: number | null;
  value: number | null;
};

export type StockReason =
  | "INITIAL"
  | "PURCHASE"
  | "USE"
  | "LOSS"
  | "COUNT"
  | "RETURN"
  | "HARVEST"
  | "MANURE";

export type StockMovement = {
  id: string;
  type: "IN" | "OUT";
  reason: StockReason;
  date: string;
  /** Always positive: the type gives the direction. */
  quantity: number;
  unitCost: number | null;
  totalCost: number | null;
  notes: string | null;
  recordedBy: string | null;
  /** The task that used the item. */
  task: { id: string; title: string } | null;
  /** Kept to feed the herds. */
  harvestLot: { id: string; lotCode: string } | null;
  /** The one that gave the manure. */
  herd: { id: string; name: string } | null;
};

export type StockItemDetail = StockItem & {
  /** The last recorded first. */
  movements: StockMovement[];
  /** The only movement that the manager can take back. */
  undoableId: string | null;
  /** False once something was taken: it can only be archived. */
  isRemovable: boolean;
};

export type StockJournal = {
  movements: (StockMovement & {
    itemId: string;
    itemName: string;
    unit: StockUnit;
  })[];
  /** Where the next page starts, if there is one. */
  next: number | null;
};

export type TaskType =
  | "SOWING"
  | "FERTILIZATION"
  | "IRRIGATION"
  | "PHYTO_TREATMENT"
  | "WEEDING"
  | "HARVEST"
  | "FEEDING"
  | "CLEANING"
  | "OTHER"
  | "VACCINATION"
  | "VET_TREATMENT"
  | "VET_VISIT";

/** Days to wait after the last dose: eggs for poultry, milk for the others. */
export type Withdrawal = {
  meatDays: number;
  milkDays: number | null;
  eggDays: number | null;
};

export type Labor = {
  quantity: number;
  unit: "HOUR" | "DAY";
  /** Empty for a technician, and until the manager writes it. */
  unitCost: number | null;
};

export type Task = {
  id: string;
  title: string;
  type: TaskType;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  /** A parcel or a herd, never both. */
  parcelId: string | null;
  herdId: string | null;
  assignedTo: { id: string; fullName: string };
  scheduledDate: string;
  completedOn: string | null;
  notes: string | null;
  /** Planned first, then what was really used. */
  inputs: {
    itemId: string;
    name: string;
    category: StockCategory;
    unit: StockUnit;
    quantity: number;
    dosePerHectare: number | null;
    cost: number | null;
  }[];
  labor: Labor | null;
  waterVolumeM3: number | null;
  /** Days to wait before a harvest. */
  darDays: number | null;
  darEndDate: string | null;
  /** Days of a treatment, or days that a feed lasts. */
  durationDays: number | null;
  /** The three that follow are for the cares of the animals. */
  dosage: string | null;
  withdrawal: Withdrawal | null;
  /** Once done: the first day on which each product can be sold again. */
  withdrawalEnds: Record<"meat" | "milk" | "egg", string | null> | null;
  /** Empty for the whole herd. */
  animals: Pick<Animal, "id" | "tagNumber">[];
  /** The next care, planned when this one was done. */
  reminder: { id: string; scheduledDate: string } | null;
  /** Empty for a technician, and without a price. */
  laborCost: number | null;
  /** Once finished, and empty for a technician. */
  totalCost: number | null;
};

export type HarvestLot = {
  id: string;
  lotCode: string;
  parcelId: string;
  cropCode: string;
  /** Such as "2026-2027", from the day of the harvest. */
  season: string;
  harvestDate: string;
  quantityKg: number;
  qualityGrade: "A" | "B" | "C";
  /** Dirhams per kilo. The prices are empty for a technician. */
  estimatedPricePerKg: number | null;
  actualPricePerKg: number | null;
  value: number | null;
  /** A treatment written down after the lot, whose interval was not over. */
  brokenDar: Dar | null;
  /** Kilos kept to feed the herds. */
  stockedKg: number;
};

export type HarvestLotDetail = HarvestLot & {
  /** The first one first. */
  stockEntries: {
    id: string;
    date: string;
    quantityKg: number;
    value: number | null;
    itemId: string;
    itemName: string;
    itemQuantity: number;
    unit: StockUnit;
  }[];
  /** What a kilo of the crop cost until now. Empty for a technician. */
  costPerKg: number | null;
};

/** Eggs or milk, from the days of a herd. */
export type AnimalLot = {
  id: string;
  lotCode: string;
  herdId: string;
  type: HerdProduction["type"];
  season: string;
  firstDay: string;
  lastDay: string;
  /** Eggs or liters. */
  quantity: number;
  qualityGrade: "A" | "B" | "C";
  /** Dirhams for an egg or a liter. The prices are empty for a technician. */
  estimatedPricePerUnit: number | null;
  actualPricePerUnit: number | null;
  value: number | null;
  /** A care written down after the lot, whose withdrawal period was not over. */
  brokenWithdrawal: Dar | null;
};

/** Dirhams, unless the name tells another unit. */
export type ProfitTotals = {
  revenue: number;
  /** The part of the revenue that comes from estimated prices. */
  estimatedRevenue: number;
  /** Kept to feed the herds, who pay it when they eat it. */
  stockedRevenue: number;
  inputCost: number;
  laborCost: number;
  /** The revenue, less the two costs. */
  margin: number;
  harvestedKg: number;
  /** Empty until something is harvested. */
  costPerKg: number | null;
  waterM3: number;
  /** Lots without any price, which the revenue misses. */
  unpricedLots: number;
};

export type LivestockTotals = {
  revenue: number;
  estimatedRevenue: number;
  /** Manure kept for the parcels, which pay it when it is spread. */
  stockedRevenue: number;
  /** The animals bought. */
  purchaseCost: number;
  feedCost: number;
  careCost: number;
  laborCost: number;
  margin: number;
  unpricedLots: number;
  /** Purchases and sales of animals without a price. */
  unpricedMovements: number;
};

export type HerdTotals = LivestockTotals & {
  herdId: string;
  product: HerdProduction["type"] | "MEAT";
  /** Liters, eggs or kilos of live weight. Empty when a weighing is missing. */
  quantity: number | null;
  costPerUnit: number | null;
};

/** Read by the manager only. */
export type Profitability = {
  /** Such as "2026-2027". */
  season: string;
  /** Those to look at, the latest first. */
  seasons: string[];
  /** Its cost per kilo leaves out the crops not harvested yet. */
  total: ProfitTotals;
  /** The best margin first, like the crops. */
  parcels: (ProfitTotals & { parcelId: string; cropCodes: string[] })[];
  /** Without a code: the works done on a bare parcel. */
  crops: (ProfitTotals & { cropCode: string | null; parcelIds: string[] })[];
  /** What no margin counts. */
  livestock: LivestockTotals;
  /** The best margin first. */
  herds: HerdTotals[];
  /** The labor of these has no price yet. The latest first. */
  unpricedWorks: { taskId: string; title: string; date: string }[];
  otherCosts: { losses: number; unassigned: number };
};

type PublicFacts<StepType> = {
  lotCode: string;
  qualityGrade: "A" | "B" | "C";
  region: Region;
  /** Empty for an individual farm. */
  cooperative: string | null;
  /** The one whose waiting time ended last. */
  treatment: Pick<Dar, "treatedOn" | "endDate"> | null;
  /** The works before the lot, grouped by type. */
  steps: { type: StepType; count: number; from: string; to: string }[];
};

export type PublicCropLot = PublicFacts<
  "SOWING" | "FERTILIZATION" | "IRRIGATION" | "WEEDING" | "PHYTO_TREATMENT"
> &
  Pick<HarvestLot, "cropCode" | "harvestDate"> & {
    kind: "CROP";
    isDarRespected: boolean;
  };

export type PublicAnimalLot = PublicFacts<
  "FEEDING" | "VACCINATION" | "VET_TREATMENT" | "VET_VISIT"
> &
  Pick<AnimalLot, "type" | "firstDay" | "lastDay"> & {
    kind: "ANIMAL";
    species: Species;
    isWithdrawalRespected: boolean;
  };

/** What anyone sees by scanning the QR code of a lot. */
export type PublicLot = PublicCropLot | PublicAnimalLot;

export type CropStage = "DORMANT" | "GROWING" | "FLOWERING" | "RIPENING";

export type ForecastDay = {
  date: string;
  /** Code of the World Meteorological Organization. */
  weatherCode: number;
  /** °C. */
  min: number;
  max: number;
  /** mm. */
  rain: number;
  /** %. */
  rainChance: number;
  /** km/h. */
  gusts: number;
};

export type Forecast = {
  current: {
    weatherCode: number;
    isDay: boolean;
    temperature: number;
    humidity: number;
    wind: number;
  };
  days: ForecastDay[];
  readAt: string;
};

export type WeatherAlert = {
  type: "RAIN" | "HEATWAVE" | "LATE_FROST" | "STRONG_WIND";
  severity: Severity;
  from: string;
  to: string;
  /** Rain in mm, worst temperature in °C, or gusts in km/h. */
  value: number;
  /** Empty for a building. */
  stage: CropStage | null;
  advice: (
    | "SUSPEND_IRRIGATION"
    | "DRAIN"
    | "HARVEST_BEFORE"
    | "COOL_BY_IRRIGATION"
    | "KEEP_SOIL_COVERED"
    | "COVER_PLANTS"
    | "SPRINKLE_AT_NIGHT"
    | "WATER_BEFORE_FROST"
    | "WATCH_FROST"
    | "SECURE_COVERS"
    | "DELAY_TREATMENT"
    | "WATER_ANIMALS"
    | "VENTILATE"
  )[];
  /** Planned works that this weather disturbs. */
  tasks: Pick<Task, "id" | "title" | "scheduledDate">[];
};

export type PlaceWeather = {
  id: string;
  /** Its place in the list of forecasts. */
  forecast: number;
  alerts: WeatherAlert[];
};

export type Weather = {
  forecasts: Forecast[];
  /** Null until something is placed on the map. */
  farm: number | null;
  /** Without the archived ones. */
  parcels: PlaceWeather[];
  buildings: PlaceWeather[];
};

export type Tokens = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
};

export type ApiError = {
  statusCode: number;
  code: string;
  fields?: { field: string; rules: string[] }[];
};

export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export type Options = { method?: string; body?: unknown; accessToken?: string };

const apiUrl = process.env.API_URL ?? "http://localhost:3001";

/** The answer as it is, for what is not JSON. A picture is sent without any change. */
export function fetchApi(
  path: string,
  { method, body, accessToken }: Options,
): Promise<Response> {
  const isFile = body instanceof Blob;
  return fetch(`${apiUrl}/api${path}`, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: {
      ...(body !== undefined && {
        "Content-Type": isFile ? body.type : "application/json",
      }),
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    },
    body: body === undefined || isFile ? body : JSON.stringify(body),
  });
}

/** Calls the API from the server of the website: the browser never sees a token. */
export async function callApi<T>(
  path: string,
  { method = "GET", body, accessToken }: Options = {},
): Promise<Result<T>> {
  try {
    const response = await fetchApi(path, { method, body, accessToken });
    const text = await response.text();
    const data: unknown = text ? JSON.parse(text) : undefined;
    return response.ok
      ? { ok: true, data: data as T }
      : { ok: false, error: data as ApiError };
  } catch (error) {
    console.error(`${method} ${path} failed`, error);
    return { ok: false, error: { statusCode: 503, code: "API_UNREACHABLE" } };
  }
}
