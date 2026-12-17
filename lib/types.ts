export interface WaselCase {
  id: string;
  title: string;
  description: string;
  targetAmount: number;
  collectedAmount: number;
  pledgedAmount: number;
  remainingToPledge: number;
  status: string;
  caseType: "Monetary" | "InKind" | string;
  createdAt: string;
  attachmentUrls: string[];
  defaultImageUrl: string | null;
  donorsCount: number;
  isUrgent: boolean;
  isAwaitingConfirmation: boolean;
  village?: string | null;
  governorate?: string | null;
  items?: { name: string; quantity?: number }[];
}
export interface TransferMethod {
  id: string; kind: string; number: string;
  recipientName: string | null; noteInstruction: string | null; isEnabled: boolean;
}
export interface PublicSettings {
  supportWhatsAppNumber: string; supportWhatsAppDisplay: string;
  villageName: string; committeeName: string;
}
export interface VillageStats { totalDeliveredItems: number; totalClosedCases: number; totalDonationAmount: number; }
