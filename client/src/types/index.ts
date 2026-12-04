export type UserRole =
  | 'Super Admin'
  | 'Bank Administrator'
  | 'Relationship Manager'
  | 'Loan Officer'
  | 'Insurance Officer'
  | 'Compliance Officer'
  | 'Management / Auditor';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  branch: string;
  status: 'Active' | 'Inactive';
  isDemo: boolean;
  avatarInitials: string;
  lastLogin: string;
  createdAt: string;
}

export interface DemoAccountOption {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  branch: string;
  avatarInitials: string;
}

export interface Customer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  customerType: 'Retail' | 'HNI' | 'SME' | 'Corporate';
  primaryAccountNumber: string;
  kycStatus: 'Verified' | 'Pending' | 'Rejected' | 'Under Review';
  riskCategory: 'Low' | 'Medium' | 'High' | 'Critical';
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
  kycDocuments: {
    id: string;
    type: string;
    documentNumber: string;
    status: 'Verified' | 'Pending' | 'Rejected';
    uploadedAt: string;
    verifiedBy?: string;
  }[];
  activityTimeline: {
    id: string;
    action: string;
    description: string;
    timestamp: string;
    actor: string;
  }[];
}

export interface BankAccount {
  id: string;
  accountNumber: string;
  customerId: string;
  customerName: string;
  accountType: 'Savings Account' | 'Current Account' | 'Fixed Deposit' | 'Recurring Deposit';
  balance: number;
  currency: string;
  branch: string;
  status: 'Active' | 'Dormant' | 'Frozen' | 'Closed';
  openingDate: string;
  interestRate: number;
  routingCode: string;
  nomineeName: string;
}

export interface Transaction {
  id: string;
  transactionDate: string;
  customerId: string;
  customerName: string;
  accountId: string;
  accountNumber: string;
  type: 'Deposit' | 'Withdrawal' | 'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'Card Payment';
  direction: 'Credit' | 'Debit';
  amount: number;
  paymentMethod: string;
  status: 'Successful' | 'Pending' | 'Failed' | 'Under Review';
  referenceNumber: string;
  description: string;
  branch: string;
  flagged: boolean;
  timeline: {
    stage: string;
    timestamp: string;
    status: 'completed' | 'pending' | 'failed' | 'review';
    note: string;
  }[];
}

export interface LoanApplication {
  id: string;
  customerId: string;
  customerName: string;
  loanType: 'Personal Loan' | 'Home Loan' | 'Vehicle Loan' | 'Business Loan' | 'Education Loan';
  requestedAmount: number;
  approvedAmount: number;
  interestRate: number;
  tenureMonths: number;
  monthlyEmi: number;
  applicationDate: string;
  assignedOfficerId: string;
  assignedOfficerName: string;
  status: 'Submitted' | 'Document Verification' | 'Under Review' | 'Approved' | 'Rejected' | 'Disbursed';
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
  timeline: {
    step: number;
    title: string;
    status: 'completed' | 'current' | 'pending' | 'rejected';
    timestamp: string;
    actor: string;
    note: string;
  }[];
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

export interface InsurancePolicy {
  id: string;
  policyNumber: string;
  customerId: string;
  customerName: string;
  insuranceType: 'Life Insurance' | 'Health Insurance' | 'Vehicle Insurance' | 'Property Insurance' | 'Business Insurance';
  planName: string;
  premiumAmount: number;
  premiumFrequency: 'Monthly' | 'Quarterly' | 'Annual';
  coverageAmount: number;
  startDate: string;
  expiryDate: string;
  status: 'Active' | 'Expired' | 'Pending Renewal' | 'Cancelled';
  assignedOfficerName: string;
  nomineeName: string;
  renewalHistory: { date: string; amount: number; note: string }[];
}

export interface InsuranceClaim {
  id: string;
  claimNumber: string;
  policyId: string;
  policyNumber: string;
  customerId: string;
  customerName: string;
  insuranceType: string;
  claimAmount: number;
  approvedAmount: number;
  incidentDate: string;
  filedDate: string;
  description: string;
  currentStage: number;
  status: 'Registered' | 'Documents Pending' | 'Under Verification' | 'Assessment' | 'Approved' | 'Rejected' | 'Settled';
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

export interface PaymentRecord {
  id: string;
  customerId: string;
  customerName: string;
  fromAccountNumber: string;
  beneficiaryName: string;
  beneficiaryAccount: string;
  amount: number;
  method: 'UPI' | 'NEFT' | 'RTGS' | 'IMPS' | 'Debit Card' | 'Credit Card';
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
  alertType: string;
  customerId: string;
  customerName: string;
  transactionId?: string;
  riskCategory: 'Low' | 'Medium' | 'High' | 'Critical';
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
