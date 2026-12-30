export type UserRole = "STUDENT" | "HOUSING_ADMIN" | "MAINTENANCE_WORKER" | "SYSTEM_ADMIN";

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  studentNumber?: string | null;
  phone?: string | null;
}

export interface AuthSession {
  tokenType: "Bearer";
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
  user: User;
}

interface LocationOptions {
  trades: string[];
  codes: string[];
}
export interface FormContext {
  roomOptions: LocationOptions;
  occupancy: {
    id: string;
    room: {
      id: string;
      roomNumber: string;
      floor: { id: string; floorNumber: number; label: string | null };
      dormitory: { id: string; code: string; name: string };
    };
  };
  publicAreas: Array<{
    options: LocationOptions;
    id: string;
    code: string;
    name: string;
    floorNumber: number | null;
  }>;
  categories: Array<{
    id: string;
    code: string;
    name: string;
    repairTypes: Array<{
      id: string;
      code: string;
      name: string;
      defaultPriority: string;
      estimatedDurationMinutes: number | null;
    }>;
  }>;
}

export interface WorkOrderLink {
  workOrder: {
    id: string;
    workOrderNo: string;
    status: string;
    priority: string;
    estimatedDurationMinutes?: number;
    actualRepairDurationMinutes?: number | null;
    repairPlan?: WorkOrderSummary["repairPlan"];
    statusHistory?: WorkOrderSummary["statusHistory"];
    scheduledDurationMinutes?: number | null;
  };
}

export interface MaintenanceRequest {
  id: string;
  requestNo: string;
  requesterId: string;
  title: string;
  description: string;
  reportedUrgency: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  preferredStartAt?: string | null;
  preferredEndAt?: string | null;
  reviewerId?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  requester?: { id: string; displayName: string; studentNumber?: string | null };
  category?: { id: string; code: string; name: string };
  repairType?: {
    id: string;
    code: string;
    name: string;
    timeProfile?: { currentEstimateMinutes: number; sampleCount: number } | null;
  } | null;
  room?: {
    id: string;
    roomNumber: string;
    floor: {
      floorNumber: number;
      label?: string | null;
      dormitory: { id: string; name: string; code: string };
    };
  } | null;
  publicArea?: {
    id: string;
    name: string;
    dormitory: { id: string; name: string; code: string };
    floor?: { floorNumber: number; label?: string | null } | null;
  } | null;
  attachments?: AttachmentInfo[];
  workOrderLinks?: WorkOrderLink[];
  statusHistory?: Array<{
    id: string;
    fromStatus?: string | null;
    toStatus: string;
    reason?: string | null;
    createdAt: string;
  }>;
}

export interface WorkOrderSummary {
  version?: number;
  id: string;
  workOrderNo: string;
  title: string;
  description?: string | null;
  priority: string;
  status: string;
  estimatedDurationMinutes: number;
  scheduledDurationMinutes?: number | null;
  workerEstimateMinutes?: number | null;
  workerReportedMinutes?: number | null;
  actualRepairDurationMinutes?: number | null;
  targetCompletionAt?: string | null;
  estimatedResolutionAt?: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  repairType?: {
    id: string;
    name: string;
    code?: string;
    category?: { name: string };
    timeProfile?: { currentEstimateMinutes: number } | null;
  };
  room?: { roomNumber: string; floor: { floorNumber: number; dormitory: { name: string } } } | null;
  publicArea?: {
    name: string;
    dormitory: { name: string };
    floor?: { floorNumber: number } | null;
  } | null;
  repairPlan?: {
    scheduledStartAt?: string | null;
    scheduledEndAt?: string | null;
    partsReady: boolean;
    skillsReady: boolean;
  } | null;
  requestLinks?: Array<{
    request: MaintenanceRequest;
  }>;
  assignments?: Array<{
    id: string;
    status: string;
    scheduledStartAt?: string | null;
    scheduledEndAt?: string | null;
    workerProfile: { id: string; user: { id: string; displayName: string; email: string } };
  }>;
  partRequirements?: Array<{
    id: string;
    quantityRequired: number;
    required: boolean;
    notes?: string | null;
    part: { id: string; code?: string; name: string; unit: string };
  }>;
  partReservations?: Array<{
    id: string;
    quantity: number;
    status: string;
    stock: {
      part: { id: string; name: string; unit?: string };
      inventoryLocation: { name: string };
    };
  }>;
  repairRecords?: Array<{
    id: string;
    startedAt: string;
    endedAt?: string | null;
    actualRepairMinutes?: number | null;
    result: string;
    workDescription: string;
    partConsumptions?: Array<{ quantity: number; part: { name: string; unit: string } }>;
    pauseReason?: string | null;
  }>;
  verifications?: Array<{
    id: string;
    result: string;
    notes?: string | null;
    verifiedAt: string;
    verifier?: { displayName: string };
  }>;
  statusHistory?: Array<{
    id: string;
    fromStatus?: string | null;
    toStatus: string;
    reason?: string | null;
    createdAt: string;
  }>;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  route?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export interface NaviResult {
  outcome: "NAVIGATE" | "CLARIFY" | "ROLE_BLOCKED" | "FALLBACK";
  intent: { code: string; label: string; confidence: number } | null;
  target: { route: string; label: string | null } | null;
  suggestions: Array<{ intentCode: string; label: string; route: string }>;
  requiresUserConfirmation: boolean;
  message: string;
}

export interface DispatchCandidate {
  workerProfileId: string;
  rank: number;
  eligible: boolean;
  totalScore: number;
  skillScore: number;
  availabilityScore: number;
  workloadScore: number;
  locationScore: number;
  partsReadinessScore: number;
  worker: { id: string; displayName: string; email: string };
  explanation?: {
    missingRequiredSkillIds?: string[];
    assignmentConflicts?: number;
    assignedMinutesOnDay?: number;
    maxDailyMinutes?: number;
    partsReady?: boolean;
  };
}

export interface OperationalIssue {
  key: string;
  type: string;
  severity: "MEDIUM" | "HIGH" | "CRITICAL";
  workOrderId: string;
  workOrderNo: string;
  title: string;
  message: string;
  route: string;
}

export interface WorkerTaskAssignment {
  id: string;
  status: string;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
  notes?: string | null;
  workOrder: WorkOrderSummary;
}
export interface AttachmentInfo {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  createdAt: string;
  url?: string;
}

export interface DuplicateCandidate {
  title: string;
  status: string;
  createdAt: string;
}

export interface PartCatalogItem {
  id: string;
  code: string;
  name: string;
  unit: string;
  category?: string | null;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
}

export interface AnalyticsSummary {
  totals: { requests: number; workOrders: number; closed: number; active: number };
  quality: {
    sampleCount: number;
    averageActualRepairMinutes: number;
    meanAbsoluteEstimateErrorMinutes: number;
    onTimeClosureRate: number;
  };
  statusCounts: Record<string, number>;
  categoryCounts: Record<string, number>;
  learnedProfiles: Array<{
    repairType: string;
    category: string;
    initialEstimateMinutes: number;
    currentEstimateMinutes: number;
    sampleCount: number;
  }>;
}
