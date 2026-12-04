import bcrypt from 'bcryptjs';
import {
  AuditLog,
  BankAccount,
  Branch,
  ClaimStatus,
  ComplianceCase,
  Customer,
  CustomerType,
  DatabaseSchema,
  Department,
  InsuranceCategory,
  InsuranceClaim,
  InsurancePolicy,
  KycStatus,
  LoanApplication,
  LoanCategory,
  LoanRepayment,
  LoanStatus,
  NotificationItem,
  PaymentMethod,
  PaymentRecord,
  PolicyStatus,
  RiskCategory,
  RoleDefinition,
  Transaction,
  TransactionStatus,
  TransactionType,
  UserAccount,
  UserRole,
} from '../types.js';

// Deterministic PRNG so demo data is realistic and reproducible
function createRng(seed = 20260405) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function calculateMonthlyEmi(principal: number, annualRate: number, tenureMonths: number): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualRate <= 0) return Math.round(principal / tenureMonths);
  const r = annualRate / 12 / 100;
  const pow = Math.pow(1 + r, tenureMonths);
  return Math.round((principal * r * pow) / (pow - 1));
}

export function generateRepaymentSchedule(loan: LoanApplication): LoanRepayment[] {
  const schedule: LoanRepayment[] = [];
  const principalTotal = loan.approvedAmount || loan.requestedAmount;
  const r = loan.interestRate / 12 / 100;
  const emi = loan.monthlyEmi || calculateMonthlyEmi(principalTotal, loan.interestRate, loan.tenureMonths);
  let balance = principalTotal;
  const startDate = new Date(loan.disbursedAt || loan.applicationDate);
  const count = Math.min(loan.tenureMonths, 24); // store first 24 installments for quick display

  for (let i = 1; i <= count; i++) {
    const due = new Date(startDate);
    due.setMonth(due.getMonth() + i);
    const interestComp = Math.round(balance * r);
    const principalComp = Math.min(balance, Math.max(0, emi - interestComp));
    balance = Math.max(0, balance - principalComp);
    const isPast = due.getTime() < Date.now();
    let status: 'Paid' | 'Upcoming' | 'Overdue' = 'Upcoming';
    if (isPast) {
      status = loan.npaFlag && i >= count - 2 ? 'Overdue' : 'Paid';
    }
    schedule.push({
      id: `REP-${loan.id}-${i}`,
      loanId: loan.id,
      customerId: loan.customerId,
      installmentNumber: i,
      dueDate: due.toISOString().slice(0, 10),
      principalComponent: principalComp,
      interestComponent: interestComp,
      totalEmi: principalComp + interestComp,
      outstandingBalance: balance,
      status,
      paidAt: status === 'Paid' ? due.toISOString().slice(0, 10) : undefined,
    });
  }
  return schedule;
}

export function buildSeedDatabase(): DatabaseSchema {
  const rng = createRng(987654321);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const randInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

  // Reference anchor date near current date (2026-12-05)
  const now = new Date('2026-12-05T10:00:00Z');
  const daysAgo = (d: number) => {
    const dt = new Date(now.getTime() - d * 86400000);
    return dt.toISOString();
  };
  const dateOnlyAgo = (d: number) => daysAgo(d).slice(0, 10);
  const dateOnlyAhead = (d: number) => {
    const dt = new Date(now.getTime() + d * 86400000);
    return dt.toISOString().slice(0, 10);
  };

  const roles: RoleDefinition[] = [
    {
      id: 'role-super-admin',
      name: 'Super Admin',
      description: 'Full platform control including RBAC, system configuration, and audit oversight.',
      permissions: ['*'],
    },
    {
      id: 'role-bank-admin',
      name: 'Bank Administrator',
      description: 'Manages core banking operations, branches, customers, accounts, and approvals.',
      permissions: [
        'dashboard:view', 'customers:read', 'customers:write', 'accounts:read', 'accounts:write',
        'accounts:transact', 'transactions:read', 'transactions:export', 'loans:read', 'loans:apply',
        'loans:review', 'loans:approve', 'insurance:read', 'insurance:write', 'insurance:claims',
        'payments:read', 'payments:write', 'compliance:read', 'reports:view', 'reports:export',
        'ai:use', 'settings:manage', 'audit:view',
      ],
    },
    {
      id: 'role-rm',
      name: 'Relationship Manager',
      description: 'Manages customer onboarding, KYC intake, account servicing, and wealth growth.',
      permissions: [
        'dashboard:view', 'customers:read', 'customers:write', 'accounts:read', 'accounts:write',
        'accounts:transact', 'transactions:read', 'loans:read', 'loans:apply', 'insurance:read',
        'payments:read', 'payments:write', 'reports:view', 'ai:use',
      ],
    },
    {
      id: 'role-loan-officer',
      name: 'Loan Officer',
      description: 'Evaluates loan applications, credit eligibility, documents, and disbursements.',
      permissions: [
        'dashboard:view', 'customers:read', 'accounts:read', 'transactions:read', 'loans:read',
        'loans:apply', 'loans:review', 'loans:approve', 'reports:view', 'reports:export', 'ai:use',
      ],
    },
    {
      id: 'role-insurance-officer',
      name: 'Insurance Officer',
      description: 'Administers policy underwriting, renewals, premium tracking, and claims settlement.',
      permissions: [
        'dashboard:view', 'customers:read', 'insurance:read', 'insurance:write', 'insurance:claims',
        'payments:read', 'reports:view', 'reports:export', 'ai:use',
      ],
    },
    {
      id: 'role-compliance-officer',
      name: 'Compliance Officer',
      description: 'Oversees KYC verification, AML monitoring, suspicious activity alerts, and audits.',
      permissions: [
        'dashboard:view', 'customers:read', 'customers:write', 'accounts:read', 'transactions:read',
        'transactions:export', 'compliance:read', 'compliance:write', 'reports:view', 'reports:export',
        'ai:use', 'audit:view',
      ],
    },
    {
      id: 'role-auditor',
      name: 'Management / Auditor',
      description: 'Read-only executive visibility into financial KPIs, reports, compliance, and audit trails.',
      permissions: [
        'dashboard:view', 'customers:read', 'accounts:read', 'transactions:read', 'transactions:export',
        'loans:read', 'insurance:read', 'payments:read', 'compliance:read', 'reports:view',
        'reports:export', 'ai:use', 'audit:view',
      ],
    },
  ];

  // Demo users (passwords are only for local demo simulation; never production credentials)
  const demoPassHash = bcrypt.hashSync('FinNovaDemo!2026', 8);
  const users: UserAccount[] = [
    {
      id: 'USR-01',
      name: 'Elena Vance',
      email: 'superadmin@finnova.demo',
      role: 'Super Admin',
      department: 'Executive & Governance',
      branch: 'HQ - Manhattan Central',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'EV',
      lastLogin: daysAgo(0),
      createdAt: dateOnlyAgo(360),
    },
    {
      id: 'USR-02',
      name: 'Marcus Sterling',
      email: 'bankadmin@finnova.demo',
      role: 'Bank Administrator',
      department: 'Core Banking Operations',
      branch: 'HQ - Manhattan Central',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'MS',
      lastLogin: daysAgo(1),
      createdAt: dateOnlyAgo(320),
    },
    {
      id: 'USR-03',
      name: 'Priya Nair',
      email: 'rm@finnova.demo',
      role: 'Relationship Manager',
      department: 'Wealth & Retail Advisory',
      branch: 'Midtown Financial Center',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'PN',
      lastLogin: daysAgo(0),
      createdAt: dateOnlyAgo(280),
    },
    {
      id: 'USR-04',
      name: 'David Thorne',
      email: 'loans@finnova.demo',
      role: 'Loan Officer',
      department: 'Credit & Lending',
      branch: 'Chicago Loop Branch',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'DT',
      lastLogin: daysAgo(1),
      createdAt: dateOnlyAgo(250),
    },
    {
      id: 'USR-05',
      name: 'Sofia Lindqvist',
      email: 'insurance@finnova.demo',
      role: 'Insurance Officer',
      department: 'Bancassurance & Claims',
      branch: 'Boston Harbor Branch',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'SL',
      lastLogin: daysAgo(2),
      createdAt: dateOnlyAgo(220),
    },
    {
      id: 'USR-06',
      name: 'Arjun Kapoor',
      email: 'compliance@finnova.demo',
      role: 'Compliance Officer',
      department: 'Risk, AML & Compliance',
      branch: 'HQ - Manhattan Central',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'AK',
      lastLogin: daysAgo(0),
      createdAt: dateOnlyAgo(200),
    },
    {
      id: 'USR-07',
      name: 'Claire Bennett',
      email: 'auditor@finnova.demo',
      role: 'Management / Auditor',
      department: 'Internal Audit & Executive',
      branch: 'San Francisco Bay Hub',
      status: 'Active',
      passwordHash: demoPassHash,
      isDemo: true,
      avatarInitials: 'CB',
      lastLogin: daysAgo(3),
      createdAt: dateOnlyAgo(180),
    },
  ];

  const branches: Branch[] = [
    { id: 'BR-01', code: 'FNV-NYC-01', name: 'HQ - Manhattan Central', city: 'New York', manager: 'Marcus Sterling', status: 'Active' },
    { id: 'BR-02', code: 'FNV-NYC-02', name: 'Midtown Financial Center', city: 'New York', manager: 'Priya Nair', status: 'Active' },
    { id: 'BR-03', code: 'FNV-CHI-01', name: 'Chicago Loop Branch', city: 'Chicago', manager: 'David Thorne', status: 'Active' },
    { id: 'BR-04', code: 'FNV-BOS-01', name: 'Boston Harbor Branch', city: 'Boston', manager: 'Sofia Lindqvist', status: 'Active' },
    { id: 'BR-05', code: 'FNV-SFO-01', name: 'San Francisco Bay Hub', city: 'San Francisco', manager: 'Claire Bennett', status: 'Active' },
    { id: 'BR-06', code: 'FNV-AUS-01', name: 'Austin Tech Corridor', city: 'Austin', manager: 'Jordan Reyes', status: 'Active' },
  ];

  const departments: Department[] = [
    { id: 'DEP-01', name: 'Core Banking Operations', head: 'Marcus Sterling', memberCount: 28, description: 'Deposit accounts, clearing, and branch servicing.' },
    { id: 'DEP-02', name: 'Wealth & Retail Advisory', head: 'Priya Nair', memberCount: 34, description: 'Customer 360 onboarding, HNI portfolios, and RM outreach.' },
    { id: 'DEP-03', name: 'Credit & Lending', head: 'David Thorne', memberCount: 22, description: 'Retail, SME, mortgage, and commercial underwriting.' },
    { id: 'DEP-04', name: 'Bancassurance & Claims', head: 'Sofia Lindqvist', memberCount: 16, description: 'Life, health, property, and commercial insurance management.' },
    { id: 'DEP-05', name: 'Risk, AML & Compliance', head: 'Arjun Kapoor', memberCount: 14, description: 'KYC governance, transaction monitoring, and case investigation.' },
    { id: 'DEP-06', name: 'Internal Audit & Executive', head: 'Claire Bennett', memberCount: 8, description: 'Executive MIS reporting and audit trail assurance.' },
  ];

  const firstNames = [
    'Aarav', 'Sophia', 'Liam', 'Maya', 'Noah', 'Olivia', 'Ethan', 'Ananya', 'Lucas', 'Isabella',
    'Mason', 'Zara', 'Alexander', 'Chloe', 'Daniel', 'Amara', 'Benjamin', 'Nadia', 'Sebastian', 'Hannah',
    'Julian', 'Meera', 'Owen', 'Elena', 'Henry', 'Riya', 'Caleb', 'Sienna', 'Gabriel', 'Tara',
  ];
  const lastNames = [
    'Patel', 'Mercer', 'Chen', 'Whitaker', 'Alvarez', 'Kowalski', 'Desai', 'Montgomery', 'Kim', 'OConnor',
    'Sinha', 'bergstrom', 'Vargas', 'Sullivan', 'Mehta', 'Gallagher', 'Foster', 'Reddy', 'Reynolds', 'Nakamura',
    'Sharma', 'Callahan', 'Moreau', 'Brooks', 'Iyer', 'Hoffman', 'Fernandez', 'Grant', 'Banerjee', 'Lawson',
  ];
  const cities = [
    { city: 'New York', state: 'NY', zip: '10005' },
    { city: 'Chicago', state: 'IL', zip: '60601' },
    { city: 'Boston', state: 'MA', zip: '02110' },
    { city: 'San Francisco', state: 'CA', zip: '94105' },
    { city: 'Austin', state: 'TX', zip: '78701' },
    { city: 'Seattle', state: 'WA', zip: '98101' },
  ];
  const occupations = [
    'Software Architect', 'VP Operations', 'Medical Surgeon', 'Management Consultant',
    'Logistics Director', 'Small Business Owner', 'Financial Controller', 'Civil Engineer',
    'Biotech Researcher', 'Corporate Counsel', 'Retail Franchise Owner', 'Architect',
  ];

  const rmUsers = [
    { id: 'USR-03', name: 'Priya Nair' },
    { id: 'USR-02', name: 'Marcus Sterling' },
    { id: 'USR-04', name: 'David Thorne' },
  ];

  // 1. Generate exactly 100 Customers
  const customers: Customer[] = [];
  const usedNames = new Set<string>();
  for (let i = 1; i <= 100; i++) {
    let fullName = '';
    do {
      fullName = `${pick(firstNames)} ${pick(lastNames)}`;
    } while (usedNames.has(fullName));
    usedNames.add(fullName);

    const id = `CUST-${1000 + i}`;
    const slug = fullName.toLowerCase().replace(/[^a-z]/g, '.');
    const cTypeRoll = rng();
    const customerType: CustomerType =
      cTypeRoll < 0.56 ? 'Retail' : cTypeRoll < 0.76 ? 'HNI' : cTypeRoll < 0.91 ? 'SME' : 'Corporate';

    const kycRoll = rng();
    const kycStatus: KycStatus =
      kycRoll < 0.74 ? 'Verified' : kycRoll < 0.88 ? 'Pending' : kycRoll < 0.96 ? 'Under Review' : 'Rejected';

    const riskRoll = rng();
    const riskCategory: RiskCategory =
      riskRoll < 0.58 ? 'Low' : riskRoll < 0.83 ? 'Medium' : riskRoll < 0.95 ? 'High' : 'Critical';
    const riskScore =
      riskCategory === 'Low' ? randInt(10, 32) :
      riskCategory === 'Medium' ? randInt(35, 62) :
      riskCategory === 'High' ? randInt(65, 84) : randInt(86, 98);

    const regDaysAgo = randInt(3, 355);
    const regDate = dateOnlyAgo(regDaysAgo);
    const loc = pick(cities);
    const rm = pick(rmUsers);
    const primaryAccountNumber = `FNV-${1000 + i}-${randInt(1000, 9999)}`;
    const annualIncome =
      customerType === 'Retail' ? randInt(48000, 145000) :
      customerType === 'HNI' ? randInt(240000, 850000) :
      customerType === 'SME' ? randInt(320000, 1400000) : randInt(1500000, 6500000);

    customers.push({
      id,
      fullName,
      email: `${slug}${i}@example.demo`,
      phone: `+1 (555) ${randInt(200, 999)}-${randInt(1000, 9999)}`,
      customerType,
      primaryAccountNumber,
      kycStatus,
      riskCategory,
      riskScore,
      registrationDate: regDate,
      status: i % 25 === 0 ? 'Inactive' : 'Active',
      dateOfBirth: `${randInt(1965, 1998)}-${String(randInt(1, 12)).padStart(2, '0')}-${String(randInt(1, 28)).padStart(2, '0')}`,
      taxId: `TAX-${randInt(100, 999)}-${randInt(10, 99)}-${randInt(1000, 9999)}`,
      occupation: customerType === 'SME' || customerType === 'Corporate' ? 'Enterprise Principal' : pick(occupations),
      annualIncome,
      address: {
        street: `${randInt(100, 980)} ${pick(['Lexington Ave', 'Market St', 'State St', 'Boylston St', 'Congress Ave', 'Pine St'])}`,
        city: loc.city,
        state: loc.state,
        postalCode: loc.zip,
        country: 'United States',
      },
      relationshipManagerId: rm.id,
      relationshipManagerName: rm.name,
      kycDocuments: [
        {
          id: `DOC-${i}-1`,
          type: 'Government Photo ID',
          documentNumber: `ID-${randInt(100000, 999999)}`,
          status: kycStatus === 'Verified' ? 'Verified' : kycStatus === 'Rejected' ? 'Rejected' : 'Pending',
          uploadedAt: regDate,
          verifiedBy: kycStatus === 'Verified' ? 'Arjun Kapoor' : undefined,
        },
        {
          id: `DOC-${i}-2`,
          type: 'Address & Tax Proof',
          documentNumber: `ADR-${randInt(100000, 999999)}`,
          status: kycStatus === 'Verified' ? 'Verified' : 'Pending',
          uploadedAt: regDate,
          verifiedBy: kycStatus === 'Verified' ? 'Priya Nair' : undefined,
        },
      ],
      activityTimeline: [
        {
          id: `ACT-${i}-1`,
          action: 'Customer Onboarded',
          description: `Profile created under ${customerType} banking segment.`,
          timestamp: daysAgo(regDaysAgo),
          actor: rm.name,
        },
        {
          id: `ACT-${i}-2`,
          action: `KYC Status: ${kycStatus}`,
          description: `Verification review recorded for ${fullName}.`,
          timestamp: daysAgo(Math.max(1, regDaysAgo - 2)),
          actor: 'Arjun Kapoor',
        },
      ],
    });
  }

  // 2. Generate exactly 120 Bank Accounts
  const accounts: BankAccount[] = [];
  const accountTypes: BankAccount['accountType'][] = [
    'Savings Account', 'Current Account', 'Fixed Deposit', 'Recurring Deposit',
  ];
  for (let i = 1; i <= 120; i++) {
    const cust = customers[(i - 1) % 100];
    const isPrimary = i <= 100;
    const accType: BankAccount['accountType'] = isPrimary
      ? (cust.customerType === 'SME' || cust.customerType === 'Corporate' ? 'Current Account' : rng() < 0.72 ? 'Savings Account' : 'Current Account')
      : pick(accountTypes);

    const baseBalance =
      cust.customerType === 'Corporate' ? randInt(120000, 680000) :
      cust.customerType === 'SME' ? randInt(45000, 260000) :
      cust.customerType === 'HNI' ? randInt(60000, 420000) : randInt(2500, 68000);

    const statusRoll = rng();
    const status: BankAccount['status'] =
      cust.status === 'Inactive' ? 'Dormant' :
      statusRoll < 0.88 ? 'Active' : statusRoll < 0.94 ? 'Dormant' : statusRoll < 0.98 ? 'Frozen' : 'Closed';

    const branch = pick(branches);
    const interestRate =
      accType === 'Fixed Deposit' ? 6.8 :
      accType === 'Recurring Deposit' ? 6.2 :
      accType === 'Savings Account' ? 3.5 : 0.5;

    accounts.push({
      id: `ACC-${2000 + i}`,
      accountNumber: isPrimary ? cust.primaryAccountNumber : `FNV-${2000 + i}-${randInt(1000, 9999)}`,
      customerId: cust.id,
      customerName: cust.fullName,
      accountType: accType,
      balance: baseBalance,
      currency: 'USD',
      branch: branch.name,
      status,
      openingDate: cust.registrationDate,
      interestRate,
      routingCode: branch.code,
      nomineeName: `${pick(firstNames)} ${cust.fullName.split(' ')[1] || 'Nominee'}`,
    });
  }

  // 3. Generate exactly 250 Transactions across the last 12 months
  const transactions: Transaction[] = [];
  const txnTypes: TransactionType[] = ['Deposit', 'Withdrawal', 'NEFT', 'RTGS', 'IMPS', 'UPI', 'Card Payment'];
  const txnDescriptions: Record<TransactionType, string[]> = {
    Deposit: ['Branch Cash Deposit', 'Payroll Direct Credit', 'Treasury Sweep Deposit', 'Cheque Clearing Credit'],
    Withdrawal: ['ATM Cash Withdrawal', 'Branch Counter Withdrawal', 'Treasury Liquidity Draw'],
    NEFT: ['Vendor Invoice Settlement (NEFT)', 'Supplier Batch Transfer', 'Consultancy Fee Payout'],
    RTGS: ['High-Value Real Estate Escrow', 'Corporate Treasury Settlement', 'Institutional Margin Transfer'],
    IMPS: ['Instant Interbank Transfer', 'Urgent Partner Payout', '24x7 IMPS Remittance'],
    UPI: ['Merchant QR Settlement', 'Peer Instant UPI Transfer', 'Utility Bill Auto-Debit'],
    'Card Payment': ['Corporate Card Travel Expense', 'Cloud Infrastructure Billing', 'POS Retail Purchase'],
  };

  for (let i = 1; i <= 250; i++) {
    const acc = accounts[randInt(0, accounts.length - 1)];
    const type = pick(txnTypes);
    const direction: 'Credit' | 'Debit' =
      type === 'Deposit' ? 'Credit' :
      type === 'Withdrawal' || type === 'Card Payment' ? 'Debit' :
      rng() < 0.45 ? 'Credit' : 'Debit';

    const amount =
      type === 'RTGS' ? randInt(15000, 125000) :
      type === 'NEFT' ? randInt(2500, 48000) :
      type === 'Deposit' ? randInt(1200, 65000) :
      type === 'Withdrawal' ? randInt(300, 14000) :
      type === 'UPI' ? randInt(45, 2800) : randInt(180, 9500);

    const statusRoll = rng();
    const status: TransactionStatus =
      statusRoll < 0.80 ? 'Successful' :
      statusRoll < 0.89 ? 'Pending' :
      statusRoll < 0.95 ? 'Under Review' : 'Failed';

    const dAgo = randInt(0, 345);
    const txnIso = daysAgo(dAgo);
    const flagged = status === 'Under Review' || amount > 75000;

    transactions.push({
      id: `TXN-${3000 + i}`,
      transactionDate: txnIso,
      customerId: acc.customerId,
      customerName: acc.customerName,
      accountId: acc.id,
      accountNumber: acc.accountNumber,
      type,
      direction,
      amount,
      paymentMethod: type,
      status,
      referenceNumber: `REF${now.getFullYear()}${String(i).padStart(5, '0')}${randInt(10, 99)}`,
      description: pick(txnDescriptions[type]),
      branch: acc.branch,
      flagged,
      timeline: [
        { stage: 'Initiated', timestamp: txnIso, status: 'completed', note: `${type} request received via ${acc.branch}` },
        { stage: 'Risk & Fraud Screening', timestamp: txnIso, status: flagged ? 'review' : 'completed', note: flagged ? 'Flagged for threshold review' : 'Automated check passed' },
        {
          stage: status === 'Successful' ? 'Settled' : status === 'Failed' ? 'Declined' : status,
          timestamp: txnIso,
          status: status === 'Successful' ? 'completed' : status === 'Failed' ? 'failed' : status === 'Under Review' ? 'review' : 'pending',
          note: status === 'Successful' ? 'Ledger updated (Simulated)' : status === 'Failed' ? 'Insufficient limit or network timeout' : 'Awaiting clearance',
        },
      ],
    });
  }
  transactions.sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));

  // 4. Generate exactly 40 Loan Applications + Repayments
  const loanApplications: LoanApplication[] = [];
  const loanRepayments: LoanRepayment[] = [];
  const loanCategories: LoanCategory[] = ['Personal Loan', 'Home Loan', 'Vehicle Loan', 'Business Loan', 'Education Loan'];
  const loanStatuses: LoanStatus[] = ['Submitted', 'Document Verification', 'Under Review', 'Approved', 'Rejected', 'Disbursed'];
  const loanSteps = [
    'Customer Information',
    'Loan Details',
    'Income & Employment',
    'Document Upload',
    'Eligibility Assessment',
    'Loan Officer Review',
    'Approval or Rejection',
    'Loan Disbursement Simulation',
  ];

  for (let i = 1; i <= 40; i++) {
    const cust = customers[randInt(0, 79)];
    const loanType = pick(loanCategories);
    const requestedAmount =
      loanType === 'Home Loan' ? randInt(180000, 750000) :
      loanType === 'Business Loan' ? randInt(75000, 450000) :
      loanType === 'Vehicle Loan' ? randInt(22000, 85000) :
      loanType === 'Education Loan' ? randInt(25000, 120000) : randInt(10000, 55000);

    const interestRate =
      loanType === 'Home Loan' ? 6.9 :
      loanType === 'Vehicle Loan' ? 8.4 :
      loanType === 'Education Loan' ? 7.5 :
      loanType === 'Business Loan' ? 10.2 : 11.8;

    const tenureMonths =
      loanType === 'Home Loan' ? pick([180, 240, 300]) :
      loanType === 'Business Loan' ? pick([36, 48, 60]) :
      loanType === 'Education Loan' ? pick([60, 84, 120]) : pick([24, 36, 48, 60]);

    const statusRoll = rng();
    const status: LoanStatus =
      statusRoll < 0.34 ? 'Disbursed' :
      statusRoll < 0.52 ? 'Approved' :
      statusRoll < 0.68 ? 'Under Review' :
      statusRoll < 0.80 ? 'Document Verification' :
      statusRoll < 0.90 ? 'Submitted' : 'Rejected';

    const currentStep =
      status === 'Disbursed' ? 8 :
      status === 'Approved' ? 7 :
      status === 'Rejected' ? 7 :
      status === 'Under Review' ? 6 :
      status === 'Document Verification' ? 4 : 3;

    const approvedAmount = status === 'Approved' || status === 'Disbursed' ? requestedAmount : 0;
    const monthlyEmi = calculateMonthlyEmi(requestedAmount, interestRate, tenureMonths);
    const appDaysAgo = randInt(2, 240);
    const appDate = dateOnlyAgo(appDaysAgo);
    const creditScore = status === 'Rejected' ? randInt(520, 625) : randInt(660, 825);
    const monthlyIncome = Math.round(cust.annualIncome / 12);
    const existingEmis = randInt(0, Math.round(monthlyIncome * 0.18));
    const eligibilityScore = Math.min(98, Math.max(28, Math.round((creditScore - 500) / 3.2)));
    const eligibilityStatus: LoanApplication['eligibilityStatus'] =
      eligibilityScore >= 65 ? 'Eligible' : eligibilityScore >= 45 ? 'Conditional' : 'Ineligible';

    const npaFlag = status === 'Disbursed' && i % 11 === 0;
    const timeline = loanSteps.map((title, idx) => {
      const stepNum = idx + 1;
      let st: 'completed' | 'current' | 'pending' | 'rejected' = 'pending';
      if (status === 'Rejected' && stepNum === 7) st = 'rejected';
      else if (status === 'Disbursed' || stepNum < currentStep) st = 'completed';
      else if (stepNum === currentStep) st = 'current';
      return {
        step: stepNum,
        title,
        status: st,
        timestamp: st === 'completed' || st === 'current' || st === 'rejected' ? daysAgo(Math.max(0, appDaysAgo - idx)) : '',
        actor: stepNum >= 6 ? 'David Thorne' : 'Priya Nair',
        note:
          st === 'rejected'
            ? 'Declined due to debt-to-income ratio or credit threshold'
            : st === 'completed'
            ? `${title} completed`
            : st === 'current'
            ? `Currently at ${title}`
            : 'Pending workflow progression',
      };
    });

    const loan: LoanApplication = {
      id: `LN-${4000 + i}`,
      customerId: cust.id,
      customerName: cust.fullName,
      loanType,
      requestedAmount,
      approvedAmount,
      interestRate,
      tenureMonths,
      monthlyEmi,
      applicationDate: appDate,
      assignedOfficerId: 'USR-04',
      assignedOfficerName: 'David Thorne',
      status,
      currentStep,
      employmentType: cust.customerType === 'SME' || cust.customerType === 'Corporate' ? 'Self-Employed / Business' : 'Salaried',
      employerName: cust.customerType === 'SME' || cust.customerType === 'Corporate' ? `${cust.fullName.split(' ')[1]} Enterprises LLC` : pick(['Apex Systems', 'Northstar Health', 'Meridian Logistics', 'Vanguard Bio']),
      monthlyIncome,
      existingEmis,
      creditScore,
      purpose: `${loanType} financing request`,
      eligibilityScore,
      eligibilityStatus,
      documents: [
        { name: 'Identity & KYC Pack', status: 'Verified', uploadedAt: appDate },
        { name: 'Income / Tax Statements (6M)', status: status === 'Submitted' ? 'Pending' : 'Verified', uploadedAt: appDate },
        { name: 'Collateral / Asset Valuation', status: currentStep >= 5 ? 'Verified' : 'Pending', uploadedAt: appDate },
      ],
      reviewNotes:
        status === 'Rejected'
          ? 'Credit score or DTI ratio outside underwriting policy.'
          : status === 'Disbursed'
          ? 'All covenants satisfied and funds disbursed (Simulated).'
          : 'Standard credit review in progress.',
      disbursedAt: status === 'Disbursed' ? dateOnlyAgo(Math.max(1, appDaysAgo - 7)) : undefined,
      npaFlag,
      timeline,
    };

    loanApplications.push(loan);
    if (status === 'Disbursed' || status === 'Approved') {
      loanRepayments.push(...generateRepaymentSchedule(loan));
    }
  }

  // 5. Generate exactly 30 Insurance Policies
  const insurancePolicies: InsurancePolicy[] = [];
  const insCategories: InsuranceCategory[] = ['Life Insurance', 'Health Insurance', 'Vehicle Insurance', 'Property Insurance', 'Business Insurance'];
  const planNames: Record<InsuranceCategory, string> = {
    'Life Insurance': 'FinNova Term Shield Premier',
    'Health Insurance': 'FinNova Comprehensive Care Plus',
    'Vehicle Insurance': 'AutoProtect Zero-Dep Cover',
    'Property Insurance': 'EstateGuard Multi-Peril Policy',
    'Business Insurance': 'Enterprise Liability & Cyber Shield',
  };

  for (let i = 1; i <= 30; i++) {
    const cust = customers[(i * 3) % 100];
    const insuranceType = insCategories[(i - 1) % insCategories.length];
    const coverageAmount =
      insuranceType === 'Life Insurance' ? randInt(250000, 1500000) :
      insuranceType === 'Business Insurance' ? randInt(500000, 2500000) :
      insuranceType === 'Property Insurance' ? randInt(200000, 900000) :
      insuranceType === 'Health Insurance' ? randInt(50000, 250000) : randInt(25000, 95000);

    const premiumAmount = Math.round(coverageAmount * (insuranceType === 'Health Insurance' ? 0.024 : 0.008));
    const statusRoll = rng();
    const status: PolicyStatus =
      statusRoll < 0.66 ? 'Active' :
      statusRoll < 0.83 ? 'Pending Renewal' :
      statusRoll < 0.94 ? 'Expired' : 'Cancelled';

    const startDaysAgo = randInt(60, 420);
    const expiryDate =
      status === 'Expired' ? dateOnlyAgo(randInt(5, 45)) :
      status === 'Pending Renewal' ? dateOnlyAhead(randInt(5, 28)) :
      dateOnlyAhead(randInt(45, 320));

    insurancePolicies.push({
      id: `POL-${5000 + i}`,
      policyNumber: `FNV-POL-${50000 + i}`,
      customerId: cust.id,
      customerName: cust.fullName,
      insuranceType,
      planName: planNames[insuranceType],
      premiumAmount,
      premiumFrequency: pick(['Annual', 'Quarterly', 'Monthly']),
      coverageAmount,
      startDate: dateOnlyAgo(startDaysAgo),
      expiryDate,
      status,
      assignedOfficerName: 'Sofia Lindqvist',
      nomineeName: `${pick(firstNames)} ${cust.fullName.split(' ')[1] || 'Family'}`,
      renewalHistory: [
        { date: dateOnlyAgo(startDaysAgo), amount: premiumAmount, note: 'Initial policy issuance' },
      ],
    });
  }

  // 6. Generate exactly 15 Insurance Claims
  const insuranceClaims: InsuranceClaim[] = [];
  const claimStages = [
    'Claim Registration',
    'Document Submission',
    'Verification',
    'Assessment',
    'Approval or Rejection',
    'Claim Settlement Simulation',
  ];
  const claimStatuses: ClaimStatus[] = [
    'Settled', 'Approved', 'Assessment', 'Under Verification', 'Documents Pending', 'Registered', 'Rejected',
  ];

  for (let i = 1; i <= 15; i++) {
    const policy = insurancePolicies[(i * 2 - 1) % insurancePolicies.length];
    const status = claimStatuses[i % claimStatuses.length];
    const currentStage =
      status === 'Settled' ? 6 :
      status === 'Approved' || status === 'Rejected' ? 5 :
      status === 'Assessment' ? 4 :
      status === 'Under Verification' ? 3 :
      status === 'Documents Pending' ? 2 : 1;

    const claimAmount = Math.round(policy.coverageAmount * (0.08 + rng() * 0.25));
    const filedDaysAgo = randInt(2, 95);
    const filedDate = dateOnlyAgo(filedDaysAgo);
    const incidentDate = dateOnlyAgo(filedDaysAgo + randInt(2, 10));

    insuranceClaims.push({
      id: `CLM-${6000 + i}`,
      claimNumber: `FNV-CLM-${8000 + i}`,
      policyId: policy.id,
      policyNumber: policy.policyNumber,
      customerId: policy.customerId,
      customerName: policy.customerName,
      insuranceType: policy.insuranceType,
      claimAmount,
      approvedAmount: status === 'Settled' || status === 'Approved' ? Math.round(claimAmount * 0.92) : 0,
      incidentDate,
      filedDate,
      description: `${policy.insuranceType} claim request for covered incident under ${policy.planName}.`,
      currentStage,
      status,
      documents: [
        { name: 'Claim Intimation Form', status: 'Verified' },
        { name: 'Supporting Bills / Incident Report', status: currentStage >= 3 ? 'Verified' : 'Pending' },
      ],
      assessorNotes: status === 'Rejected' ? 'Claim outside coverage waiting period.' : 'Reviewed by Sofia Lindqvist.',
      timeline: claimStages.map((title, idx) => {
        const stNum = idx + 1;
        let st: 'completed' | 'current' | 'pending' | 'rejected' = 'pending';
        if (status === 'Rejected' && stNum === 5) st = 'rejected';
        else if (status === 'Settled' || stNum < currentStage) st = 'completed';
        else if (stNum === currentStage) st = 'current';
        return {
          stage: stNum,
          title,
          status: st,
          timestamp: st !== 'pending' ? daysAgo(Math.max(0, filedDaysAgo - idx)) : '',
          actor: 'Sofia Lindqvist',
          note: `${title} (${st})`,
        };
      }),
    });
  }

  // 7. Generate 32 Payment Records (Scheduled, Recurring, Requests, History, Failed)
  const payments: PaymentRecord[] = [];
  const payMethods: PaymentMethod[] = ['UPI', 'NEFT', 'RTGS', 'IMPS', 'Debit Card', 'Credit Card'];
  const beneficiaries = [
    'Apex Cloud Services', 'Metro Power & Utilities', 'Global Freight Logistics',
    'Meridian Commercial Realty', 'Horizon Health Network', 'Vanguard Payroll Clearing',
  ];

  for (let i = 1; i <= 32; i++) {
    const acc = accounts[i * 3 % accounts.length];
    const category: PaymentRecord['category'] =
      i <= 10 ? 'One-Time' : i <= 18 ? 'Scheduled' : i <= 25 ? 'Recurring' : 'Request';
    const status: PaymentRecord['status'] =
      category === 'Scheduled' ? 'Scheduled' :
      i % 6 === 0 ? 'Failed' :
      category === 'Request' && i % 2 === 0 ? 'Pending' : 'Completed';

    payments.push({
      id: `PAY-${7000 + i}`,
      customerId: acc.customerId,
      customerName: acc.customerName,
      fromAccountNumber: acc.accountNumber,
      beneficiaryName: pick(beneficiaries),
      beneficiaryAccount: `EXT-${randInt(100000, 999999)}`,
      amount: randInt(250, 28500),
      method: pick(payMethods),
      category,
      frequency: category === 'Recurring' ? pick(['Weekly', 'Monthly', 'Quarterly']) : 'Once',
      scheduledDate: category === 'Scheduled' ? dateOnlyAhead(randInt(1, 25)) : dateOnlyAgo(randInt(0, 45)),
      executedAt: status === 'Completed' ? daysAgo(randInt(0, 40)) : undefined,
      status,
      failureReason: status === 'Failed' ? pick(['Beneficiary bank gateway timeout', 'Daily velocity limit exceeded', 'Insufficient simulated funds']) : undefined,
      referenceNumber: `PAYREF-${90000 + i}`,
    });
  }

  // 8. Generate exactly 25 Compliance Alerts / Cases
  const complianceCases: ComplianceCase[] = [];
  const alertTypes: ComplianceCase['alertType'][] = [
    'AML Structuring',
    'High-Value Velocity',
    'KYC Discrepancy',
    'Dormant Account Reactivation',
    'Cross-Border Anomaly',
    'Identity Mismatch',
  ];
  const highRiskCustomers = customers.filter((c) => c.riskCategory === 'High' || c.riskCategory === 'Critical');
  const flaggedTxns = transactions.filter((t) => t.flagged);

  for (let i = 1; i <= 25; i++) {
    const cust = highRiskCustomers.length > 0 && i <= 15
      ? highRiskCustomers[(i - 1) % highRiskCustomers.length]
      : customers[(i * 4) % customers.length];
    const txn = flaggedTxns.length > 0 ? flaggedTxns[(i - 1) % flaggedTxns.length] : undefined;
    const alertType = alertTypes[(i - 1) % alertTypes.length];
    const riskCategory: RiskCategory = i <= 5 ? 'Critical' : i <= 13 ? 'High' : i <= 21 ? 'Medium' : 'Low';
    const statusRoll = rng();
    const status: ComplianceCase['status'] =
      statusRoll < 0.36 ? 'Open' :
      statusRoll < 0.56 ? 'Under Investigation' :
      statusRoll < 0.68 ? 'Escalated' :
      statusRoll < 0.90 ? 'Resolved' : 'Dismissed';
    const createdDaysAgo = randInt(1, 60);

    complianceCases.push({
      id: `CMP-${8000 + i}`,
      title: `${alertType} Alert — ${cust.fullName}`,
      alertType,
      customerId: cust.id,
      customerName: cust.fullName,
      transactionId: txn?.id,
      riskCategory,
      riskScore: riskCategory === 'Critical' ? randInt(86, 98) : riskCategory === 'High' ? randInt(68, 85) : riskCategory === 'Medium' ? randInt(40, 65) : randInt(15, 35),
      status,
      assignedTo: 'Arjun Kapoor',
      createdAt: daysAgo(createdDaysAgo),
      updatedAt: daysAgo(Math.max(0, createdDaysAgo - 1)),
      description: `Simulated rule trigger for ${alertType.toLowerCase()} involving ${cust.fullName} (${cust.id}). Requires officer review.`,
      resolutionNotes: status === 'Resolved' ? 'Customer documentation verified; alert closed after review.' : '',
      auditTrail: [
        { timestamp: daysAgo(createdDaysAgo), actor: 'FinNova Risk Engine (Demo)', action: `Generated ${riskCategory} priority case` },
        ...(status !== 'Open'
          ? [{ timestamp: daysAgo(Math.max(0, createdDaysAgo - 1)), actor: 'Arjun Kapoor', action: `Updated case status to ${status}` }]
          : []),
      ],
    });
  }

  // 9. Generate exactly 50 Notifications
  const notifications: NotificationItem[] = [];
  const notifTemplates: { category: NotificationItem['category']; severity: NotificationItem['severity']; title: string; msg: string; link: string }[] = [
    { category: 'Loan', severity: 'info', title: 'New loan application received', msg: 'A new credit application has entered the intake queue.', link: '/loans' },
    { category: 'Loan', severity: 'warning', title: 'Loan application awaiting approval', msg: 'Credit committee sign-off required for pending underwriting case.', link: '/loans' },
    { category: 'KYC', severity: 'warning', title: 'KYC verification pending', msg: 'Customer identity documentation awaits compliance verification.', link: '/customers' },
    { category: 'Insurance', severity: 'warning', title: 'Insurance policy expiring soon', msg: 'Policy renewal window closes within 30 days.', link: '/insurance' },
    { category: 'Compliance', severity: 'critical', title: 'Suspicious transaction detected', msg: 'Simulated high-velocity alert raised for compliance review.', link: '/compliance' },
    { category: 'Payment', severity: 'critical', title: 'Payment processing failed', msg: 'Scheduled payment instruction failed due to gateway timeout.', link: '/payments' },
    { category: 'Customer', severity: 'success', title: 'New customer registered', msg: 'Customer 360 profile created and assigned to Relationship Manager.', link: '/customers' },
  ];

  for (let i = 1; i <= 50; i++) {
    const tpl = notifTemplates[(i - 1) % notifTemplates.length];
    const cust = customers[(i * 2) % customers.length];
    notifications.push({
      id: `NTF-${9000 + i}`,
      title: tpl.title,
      message: `${tpl.msg} (${cust.fullName} • ${cust.id})`,
      category: tpl.category,
      severity: tpl.severity,
      read: i > 14, // 14 unread, 36 read
      link: tpl.link,
      createdAt: daysAgo(Math.floor((i - 1) / 2)),
      targetRole: 'all',
    });
  }

  // 10. Generate Audit Logs
  const auditLogs: AuditLog[] = [
    {
      id: 'AUD-10001',
      timestamp: daysAgo(0),
      actorId: 'USR-01',
      actorName: 'Elena Vance',
      actorRole: 'Super Admin',
      action: 'SYSTEM_SEED_VERIFIED',
      module: 'Administration',
      targetId: 'DEMO-ENV',
      details: 'Verified seeded BFSI stakeholder demonstration dataset.',
      ipAddress: '10.24.18.10',
    },
    {
      id: 'AUD-10002',
      timestamp: daysAgo(1),
      actorId: 'USR-06',
      actorName: 'Arjun Kapoor',
      actorRole: 'Compliance Officer',
      action: 'COMPLIANCE_CASE_REVIEW',
      module: 'Risk & Compliance',
      targetId: complianceCases[0]?.id || 'CMP-8001',
      details: 'Reviewed flagged high-velocity alert and logged investigation note.',
      ipAddress: '10.24.18.42',
    },
    {
      id: 'AUD-10003',
      timestamp: daysAgo(1),
      actorId: 'USR-04',
      actorName: 'David Thorne',
      actorRole: 'Loan Officer',
      action: 'LOAN_UNDERWRITING_UPDATE',
      module: 'Loan Management',
      targetId: loanApplications[0]?.id || 'LN-4001',
      details: 'Completed eligibility assessment and verified income documents.',
      ipAddress: '10.24.22.15',
    },
    {
      id: 'AUD-10004',
      timestamp: daysAgo(2),
      actorId: 'USR-05',
      actorName: 'Sofia Lindqvist',
      actorRole: 'Insurance Officer',
      action: 'CLAIM_ASSESSMENT_LOGGED',
      module: 'Insurance Management',
      targetId: insuranceClaims[0]?.id || 'CLM-6001',
      details: 'Updated claim settlement assessment schedule.',
      ipAddress: '10.24.30.19',
    },
  ];

  return {
    users,
    roles,
    customers,
    accounts,
    transactions,
    loanApplications,
    loanRepayments,
    insurancePolicies,
    insuranceClaims,
    payments,
    complianceCases,
    notifications,
    auditLogs,
    branches,
    departments,
    systemConfig: {
      environmentLabel: 'DEMO',
      institutionName: 'FinNova Global Financial Services',
      defaultCurrency: 'USD',
      highValueTxnThreshold: 50000,
      autoFlagAmlThreshold: 75000,
      minLoanCreditScore: 640,
      sessionTimeoutMinutes: 60,
      aiAssistantEnabled: true,
      aiModelName: 'gemini-2.5-flash',
    },
  };
}
