export type UserRole =
  | 'Super Admin'
  | 'Bank Administrator'
  | 'Relationship Manager'
  | 'Loan Officer'
  | 'Insurance Officer'
  | 'Compliance Officer'
  | 'Management / Auditor';

export interface RoleDefinition {
  id: string;
  name: UserRole;
  description: string;
  permissions: string[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  branch: string;
  status: 'Active' | 'Inactive';
  passwordHash: string;
  isDemo: boolean;
  avatarInitials: string;
  lastLogin: string;
  createdAt: string;
}

export type CustomerType = 'Retail' | 'HNI' | 'SME' | 'Corporate';
export type KycStatus = 'Verified' | 'Pending' | 'Rejected' | 'Under Review';
export type RiskCategory = 'Low' | 'Medium' | 'High' | 'Critical';

export interface KycDocument {
  id: string;
  type: string;
  documentNumber: string;
  status: 'Verified' | 'Pending' | 'Rejected';
  uploadedAt: string;
  verifiedBy?: string;
}

export interface ActivityEvent {
  id: string;
  action: string;
  description: string;
  timestamp: string;
  actor: string;
}

export interface Customer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  customerType: CustomerType;
  primaryAccountNumber: string;
  kycStatus: KycStatus;
  riskCategory: RiskCategory;
  riskScore: number;
  registrationDate: string;
  status: 'Active' | 'Inactive';
  dateOfBirth: string;
  taxId: string;
  occupation: string;
  annualIncome: number;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  relationshipManagerId: string;
  relationshipManagerName: string;
  kycDocuments: KycDocument[];
  activityTimeline: ActivityEvent[];
}

export type AccountType = 'Savings Account' | 'Current Account' | 'Fixed Deposit' | 'Recurring Deposit';
export type AccountStatus = 'Active' | 'Dormant' | 'Frozen' | 'Closed';

export interface BankAccount {
  id: string;
  accountNumber: string;
  customerId: string;
  customerName: string;
  accountType: AccountType;
  balance: number;
  currency: string;
  branch: string;
  status: AccountStatus;
  openingDate: string;
  interestRate: number;
  routingCode: string;
  nomineeName: string;
}

export type TransactionType =
  | 'Deposit'
  | 'Withdrawal'
  | 'NEFT'
  | 'RTGS'
  | 'IMPS'
  | 'UPI'
  | 'Card Payment';

export type TransactionStatus = 'Successful' | 'Pending' | 'Failed' | 'Under Review';

export interface TransactionTimelineStep {
  stage: string;
  timestamp: string;
  status: 'completed' | 'pending' | 'failed' | 'review';
  note: string;
}

export interface Transaction {
  id: string;
  transactionDate: string;
  customerId: string;
  customerName: string;
  accountId: string;
  accountNumber: string;
  type: TransactionType;
  direction: 'Credit' | 'Debit';
  amount: number;
  paymentMethod: string;
  status: TransactionStatus;
  referenceNumber: string;
  description: string;
  branch: string;
  flagged: boolean;
  timeline: TransactionTimelineStep[];
}

export type LoanCategory =
  | 'Personal Loan'
  | 'Home Loan'
  | 'Vehicle Loan'
  | 'Business Loan'
  | 'Education Loan';

export type LoanStatus =
  | 'Submitted'
  | 'Document Verification'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Disbursed';

export interface LoanTimelineItem {
  step: number;
  title: string;
  status: 'completed' | 'current' | 'pending' | 'rejected';
  timestamp: string;
  actor: string;
  note: string;
}

export interface LoanApplication {
  id: string;
  customerId: string;
  customerName: string;
  loanType: LoanCategory;
  requestedAmount: number;
  approvedAmount: number;
  interestRate: number;
  tenureMonths: number;
  monthlyEmi: number;
  applicationDate: string;
  assignedOfficerId: string;
  assignedOfficerName: string;
  status: LoanStatus;
  currentStep: number;
  employmentType: string;
  employerName: string;
  monthlyIncome: number;
  existingEmis: number;
  creditScore: number;
  purpose: string;
  eligibilityScore: number;
  eligibilityStatus: 'Eligible' | 'Conditional' | 'Ineligible';
  documents: { name: string; status: 'Verified' | 'Pending' | 'Rejected'; uploadedAt: string }[];
  reviewNotes: string;
  disbursedAt?: string;
  npaFlag: boolean;
  timeline: LoanTimelineItem[];
}

export interface LoanRepayment {
  id: string;
  loanId: string;
  customerId: string;
  installmentNumber: number;
  dueDate: string;
  principalComponent: number;
  interestComponent: number;
  totalEmi: number;
  outstandingBalance: number;
  status: 'Paid' | 'Upcoming' | 'Overdue';
  paidAt?: string;
}

export type InsuranceCategory =
  | 'Life Insurance'
  | 'Health Insurance'
  | 'Vehicle Insurance'
  | 'Property Insurance'
  | 'Business Insurance';

export type PolicyStatus = 'Active' | 'Expired' | 'Pending Renewal' | 'Cancelled';

export interface InsurancePolicy {
  id: string;
  policyNumber: string;
  customerId: string;
  customerName: string;
  insuranceType: InsuranceCategory;
  planName: string;
  premiumAmount: number;
  premiumFrequency: 'Monthly' | 'Quarterly' | 'Annual';
  coverageAmount: number;
  startDate: string;
  expiryDate: string;
  status: PolicyStatus;
  assignedOfficerName: string;
  nomineeName: string;
  renewalHistory: { date: string; amount: number; note: string }[];
}

export type ClaimStatus =
  | 'Registered'
  | 'Documents Pending'
  | 'Under Verification'
  | 'Assessment'
  | 'Approved'
  | 'Rejected'
  | 'Settled';

export interface InsuranceClaim {
  id: string;
  claimNumber: string;
  policyId: string;
  policyNumber: string;
  customerId: string;
  customerName: string;
  insuranceType: InsuranceCategory;
  claimAmount: number;
  approvedAmount: number;
  incidentDate: string;
  filedDate: string;
  description: string;
  currentStage: number;
  status: ClaimStatus;
  documents: { name: string; status: 'Verified' | 'Pending' }[];
  assessorNotes: string;
  timeline: {
    stage: number;
    title: string;
    status: 'completed' | 'current' | 'pending' | 'rejected';
    timestamp: string;
    actor: string;
    note: string;
  }[];
}

export type PaymentMethod = 'UPI' | 'NEFT' | 'RTGS' | 'IMPS' | 'Debit Card' | 'Credit Card';

export interface PaymentRecord {
  id: string;
  customerId: string;
  customerName: string;
  fromAccountNumber: string;
  beneficiaryName: string;
  beneficiaryAccount: string;
  amount: number;
  method: PaymentMethod;
  category: 'One-Time' | 'Request' | 'Scheduled' | 'Recurring';
  frequency: 'Once' | 'Weekly' | 'Monthly' | 'Quarterly';
  scheduledDate: string;
  executedAt?: string;
  status: 'Completed' | 'Pending' | 'Scheduled' | 'Failed';
  failureReason?: string;
  referenceNumber: string;
}

export interface ComplianceCase {
  id: string;
  title: string;
  alertType:
    | 'AML Structuring'
    | 'High-Value Velocity'
    | 'KYC Discrepancy'
    | 'Dormant Account Reactivation'
    | 'Cross-Border Anomaly'
    | 'Identity Mismatch';
  customerId: string;
  customerName: string;
  transactionId?: string;
  riskCategory: RiskCategory;
  riskScore: number;
  status: 'Open' | 'Under Investigation' | 'Escalated' | 'Resolved' | 'Dismissed';
  assignedTo: string;
  createdAt: string;
  updatedAt: string;
  description: string;
  resolutionNotes: string;
  auditTrail: { timestamp: string; actor: string; action: string }[];
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'Loan' | 'KYC' | 'Insurance' | 'Compliance' | 'Payment' | 'Customer' | 'System';
  severity: 'info' | 'warning' | 'critical' | 'success';
  read: boolean;
  link: string;
  createdAt: string;
  targetRole: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  targetId: string;
  details: string;
  ipAddress: string;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  manager: string;
  status: 'Active' | 'Inactive';
}

export interface Department {
  id: string;
  name: string;
  head: string;
  memberCount: number;
  description: string;
}

export interface SystemConfig {
  environmentLabel: string;
  institutionName: string;
  defaultCurrency: string;
  highValueTxnThreshold: number;
  autoFlagAmlThreshold: number;
  minLoanCreditScore: number;
  sessionTimeoutMinutes: number;
  aiAssistantEnabled: boolean;
  aiModelName: string;
}

export interface DatabaseSchema {
  users: UserAccount[];
  roles: RoleDefinition[];
  customers: Customer[];
  accounts: BankAccount[];
  transactions: Transaction[];
  loanApplications: LoanApplication[];
  loanRepayments: LoanRepayment[];
  insurancePolicies: InsurancePolicy[];
  insuranceClaims: InsuranceClaim[];
  payments: PaymentRecord[];
  complianceCases: ComplianceCase[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  branches: Branch[];
  departments: Department[];
  systemConfig: SystemConfig;
}
