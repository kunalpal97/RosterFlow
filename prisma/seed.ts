import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding RosterFlow database with real-life D2C operations data...");

  await prisma.organizationSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      organizationName: "RosterFlow Operations",
      timezone: "Asia/Kolkata",
      defaultMaxHoursPerWk: 48,
      standardShiftHours: 8,
    },
  });

  await prisma.auditLog.deleteMany();
  await prisma.rosterConflict.deleteMany();
  await prisma.rosterEntry.deleteMany();
  await prisma.roster.deleteMany();
  await prisma.employeeAvailability.deleteMany();
  await prisma.leaveRequest.deleteMany();
  await prisma.publicHoliday.deleteMany();
  await prisma.employeeAssignment.deleteMany();
  await prisma.brandProcessRule.deleteMany();
  await prisma.user.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.pod.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.process.deleteMany();

  // 1. Processes
  const processesData = [
    { code: "CS", name: "Customer Support", description: "Inbound tickets, chat & voice support" },
    { code: "ACC", name: "Abandoned Cart Conversions", description: "Checkout recovery & outbound calls" },
    { code: "RET", name: "Retention", description: "Subscription saves & repeat orders" },
    { code: "NDR", name: "Non-Delivery Report", description: "Courier exceptions & RTO reduction" },
  ];

  const processes: Record<string, { id: string; code: string; name: string }> = {};
  for (const p of processesData) {
    processes[p.code] = await prisma.process.create({ data: p });
  }

  // 2. Real-Life Operational Pods
  const podsData = [
    { name: "Beauty & Skincare Ops", description: "Skincare, cosmetics & personal care D2C brands" },
    { name: "Apparel & Travel Ops", description: "Fashion, footwear & luggage D2C brands" },
    { name: "Health & Wellness Ops", description: "Nutrition, ayurveda & supplement brands" },
    { name: "Electronics & Home Ops", description: "Consumer tech, audio & home D2C brands" },
  ];

  const pods: Record<string, { id: string; name: string }> = {};
  for (const pod of podsData) {
    pods[pod.name] = await prisma.pod.create({ data: pod });
  }

  // 3. 32 Employees across 4 Pods (4 Pod Leads + 28 Specialists)
  const employeesInput = [
    // Beauty & Skincare Ops (8)
    { name: "Aarav Mehta", email: "aarav.mehta@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: true, off: 0, pref: 0 },
    { name: "Priya Sharma", email: "priya.sharma@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 0, pref: 0 },
    { name: "Rohan Kapoor", email: "rohan.kapoor@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 1, pref: 1 },
    { name: "Ananya Iyer", email: "ananya.iyer@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 2, pref: 2 },
    { name: "Vikram Nair", email: "vikram.nair@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 3, pref: 0 },
    { name: "Sneha Patel", email: "sneha.patel@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 4, pref: 4 },
    { name: "Kabir Malhotra", email: "kabir.malhotra@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 5, pref: 5 },
    { name: "Meera Krishnan", email: "meera.krishnan@shiftcraft.io", pod: "Beauty & Skincare Ops", isPodLead: false, off: 6, pref: 6 },

    // Apparel & Travel Ops (8)
    { name: "Divya Nair", email: "divya.nair@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: true, off: 0, pref: 0 },
    { name: "Arjun Reddy", email: "arjun.reddy@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 1, pref: 1 },
    { name: "Neha Verma", email: "neha.verma@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 2, pref: 0 },
    { name: "Siddharth Rao", email: "siddharth.rao@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 3, pref: 3 },
    { name: "Pooja Joshi", email: "pooja.joshi@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 4, pref: 4 },
    { name: "Karan Gill", email: "karan.gill@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 5, pref: 5 },
    { name: "Riya Deshmukh", email: "riya.deshmukh@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 6, pref: 6 },
    { name: "Aditya Kulkarni", email: "aditya.kulkarni@shiftcraft.io", pod: "Apparel & Travel Ops", isPodLead: false, off: 0, pref: 0 },

    // Health & Wellness Ops (8)
    { name: "Nikhil Bansal", email: "nikhil.bansal@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: true, off: 0, pref: 0 },
    { name: "Tanvi Shah", email: "tanvi.shah@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 1, pref: 1 },
    { name: "Manish Tiwari", email: "manish.tiwari@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 2, pref: 2 },
    { name: "Ishita Bose", email: "ishita.bose@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 3, pref: 3 },
    { name: "Gaurav Saxena", email: "gaurav.saxena@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 4, pref: 0 },
    { name: "Shreya Menon", email: "shreya.menon@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 5, pref: 5 },
    { name: "Rahul Chauhan", email: "rahul.chauhan@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 6, pref: 6 },
    { name: "Aditi Sengupta", email: "aditi.sengupta@shiftcraft.io", pod: "Health & Wellness Ops", isPodLead: false, off: 0, pref: 0 },

    // Electronics & Home Ops (8)
    { name: "Varun Khanna", email: "varun.khanna@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: true, off: 0, pref: 0 },
    { name: "Kriti Agarwal", email: "kriti.agarwal@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 1, pref: 1 },
    { name: "Saurabh Mishra", email: "saurabh.mishra@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 2, pref: 2 },
    { name: "Nandini Pillai", email: "nandini.pillai@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 3, pref: 3 },
    { name: "Harsh Vardhan", email: "harsh.vardhan@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 4, pref: 4 },
    { name: "Simran Kaur", email: "simran.kaur@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 5, pref: 5 },
    { name: "Deepak Yadav", email: "deepak.yadav@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 6, pref: 6 },
    { name: "Pallavi Hegde", email: "pallavi.hegde@shiftcraft.io", pod: "Electronics & Home Ops", isPodLead: false, off: 0, pref: 0 },
  ];

  const employees: Record<string, { id: string; name: string; email: string; podId: string }> = {};
  for (const emp of employeesInput) {
    employees[emp.email] = await prisma.employee.create({
      data: {
        name: emp.name,
        email: emp.email,
        podId: pods[emp.pod].id,
        isPodLead: emp.isPodLead,
        defaultWeeklyOffDay: emp.off,
        preferredWeeklyOffDay: emp.pref,
        isActive: true,
      },
    });
  }

  // 4. 20 Real-Life D2C Brands: 16 Single-Resource (~80%) + 4 Multi-Resource (~20%)
  const singleBrands = [
    { code: "MNML", name: "Minimalist Skincare", emp: "priya.sharma@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "ACC"] },
    { code: "PLUM", name: "Plum Goodness", emp: "rohan.kapoor@shiftcraft.io", mode: "DAILY_EXCEPT_HOLIDAYS", procs: ["CS", "RET"] },
    { code: "DOTK", name: "Dot & Key", emp: "ananya.iyer@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "NDR"] },
    { code: "PILG", name: "Pilgrim Beauty", emp: "vikram.nair@shiftcraft.io", mode: "ALL_365", procs: ["CS", "ACC"] },
    { code: "SNTC", name: "Snitch Apparel", emp: "arjun.reddy@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "NDR"] },
    { code: "SOLD", name: "The Souled Store", emp: "neha.verma@shiftcraft.io", mode: "DAILY_EXCEPT_HOLIDAYS", procs: ["CS", "ACC"] },
    { code: "MOKO", name: "Mokobara Travel", emp: "siddharth.rao@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "RET"] },
    { code: "NEEM", name: "Neeman's Shoes", emp: "pooja.joshi@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "NDR"] },
    { code: "KAPV", name: "Kapiva Ayurveda", emp: "tanvi.shah@shiftcraft.io", mode: "DAILY_EXCEPT_HOLIDAYS", procs: ["CS", "RET"] },
    { code: "WELL", name: "Wellbeing Nutrition", emp: "manish.tiwari@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "ACC"] },
    { code: "WTFD", name: "The Whole Truth", emp: "ishita.bose@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "NDR"] },
    { code: "GYNO", name: "Gynoveda Care", emp: "gaurav.saxena@shiftcraft.io", mode: "DAILY_EXCEPT_HOLIDAYS", procs: ["CS", "ACC"] },
    { code: "NOIS", name: "Noise Wearables", emp: "kriti.agarwal@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "NDR"] },
    { code: "WAKE", name: "Wakefit Home", emp: "saurabh.mishra@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS", "RET"] },
    { code: "SLPY", name: "Sleepy Owl Coffee", emp: "nandini.pillai@shiftcraft.io", mode: "DAILY_EXCEPT_HOLIDAYS", procs: ["CS", "ACC"] },
    { code: "FOXT", name: "Foxtale Skin", emp: "priya.sharma@shiftcraft.io", mode: "NO_SUNDAYS_OR_HOLIDAYS", procs: ["CS"] },
  ];

  for (const sb of singleBrands) {
    const brand = await prisma.brand.create({ data: { code: sb.code, name: sb.name } });
    for (const pCode of sb.procs) {
      await prisma.brandProcessRule.create({
        data: {
          brandId: brand.id,
          processId: processes[pCode].id,
          operatingMode: sb.mode,
          minStaffPerDay: 1,
        },
      });
      await prisma.employeeAssignment.create({
        data: {
          employeeId: employees[sb.emp].id,
          brandId: brand.id,
          processId: processes[pCode].id,
          isPrimary: true,
          priority: 1,
        },
      });
    }
  }

  // 4 Multi-Resource Brands (~20%)
  const mama = await prisma.brand.create({ data: { code: "MAMA", name: "Mamaearth D2C" } });
  await prisma.brandProcessRule.createMany({
    data: [
      { brandId: mama.id, processId: processes.CS.id, operatingMode: "ALL_365", minStaffPerDay: 1 },
      { brandId: mama.id, processId: processes.ACC.id, operatingMode: "DAILY_EXCEPT_HOLIDAYS", minStaffPerDay: 1 },
      { brandId: mama.id, processId: processes.NDR.id, operatingMode: "NO_SUNDAYS_OR_HOLIDAYS", minStaffPerDay: 1 },
    ],
  });
  await prisma.employeeAssignment.createMany({
    data: [
      { employeeId: employees["sneha.patel@shiftcraft.io"].id, brandId: mama.id, processId: processes.CS.id, isPrimary: true, priority: 1 },
      { employeeId: employees["kabir.malhotra@shiftcraft.io"].id, brandId: mama.id, processId: processes.CS.id, isPrimary: false, priority: 2 },
      { employeeId: employees["meera.krishnan@shiftcraft.io"].id, brandId: mama.id, processId: processes.ACC.id, isPrimary: true, priority: 1 },
      { employeeId: employees["kabir.malhotra@shiftcraft.io"].id, brandId: mama.id, processId: processes.NDR.id, isPrimary: true, priority: 1 },
    ],
  });

  const boat = await prisma.brand.create({ data: { code: "BOAT", name: "boAt Audio Care" } });
  await prisma.brandProcessRule.createMany({
    data: [
      { brandId: boat.id, processId: processes.CS.id, operatingMode: "ALL_365", minStaffPerDay: 2 },
      { brandId: boat.id, processId: processes.RET.id, operatingMode: "NO_SUNDAYS_OR_HOLIDAYS", minStaffPerDay: 1 },
    ],
  });
  await prisma.employeeAssignment.createMany({
    data: [
      { employeeId: employees["karan.gill@shiftcraft.io"].id, brandId: boat.id, processId: processes.CS.id, isPrimary: true, priority: 1 },
      { employeeId: employees["riya.deshmukh@shiftcraft.io"].id, brandId: boat.id, processId: processes.CS.id, isPrimary: true, priority: 1 },
      { employeeId: employees["aditya.kulkarni@shiftcraft.io"].id, brandId: boat.id, processId: processes.CS.id, isPrimary: false, priority: 2 },
      { employeeId: employees["aditya.kulkarni@shiftcraft.io"].id, brandId: boat.id, processId: processes.RET.id, isPrimary: true, priority: 1 },
    ],
  });

  const hlth = await prisma.brand.create({ data: { code: "HLTH", name: "HealthKart Pro" } });
  await prisma.brandProcessRule.createMany({
    data: [
      { brandId: hlth.id, processId: processes.CS.id, operatingMode: "DAILY_EXCEPT_HOLIDAYS", minStaffPerDay: 1 },
      { brandId: hlth.id, processId: processes.ACC.id, operatingMode: "DAILY_EXCEPT_HOLIDAYS", minStaffPerDay: 1 },
    ],
  });
  await prisma.employeeAssignment.createMany({
    data: [
      { employeeId: employees["shreya.menon@shiftcraft.io"].id, brandId: hlth.id, processId: processes.CS.id, isPrimary: true, priority: 1 },
      { employeeId: employees["rahul.chauhan@shiftcraft.io"].id, brandId: hlth.id, processId: processes.CS.id, isPrimary: false, priority: 2 },
      { employeeId: employees["rahul.chauhan@shiftcraft.io"].id, brandId: hlth.id, processId: processes.ACC.id, isPrimary: true, priority: 1 },
      { employeeId: employees["aditi.sengupta@shiftcraft.io"].id, brandId: hlth.id, processId: processes.ACC.id, isPrimary: false, priority: 2 },
    ],
  });

  const sugr = await prisma.brand.create({ data: { code: "SUGR", name: "Sugar Cosmetics" } });
  await prisma.brandProcessRule.createMany({
    data: [
      { brandId: sugr.id, processId: processes.CS.id, operatingMode: "ALL_365", minStaffPerDay: 1 },
      { brandId: sugr.id, processId: processes.ACC.id, operatingMode: "ALL_365", minStaffPerDay: 1 },
      { brandId: sugr.id, processId: processes.NDR.id, operatingMode: "NO_SUNDAYS_OR_HOLIDAYS", minStaffPerDay: 1 },
    ],
  });
  await prisma.employeeAssignment.createMany({
    data: [
      { employeeId: employees["harsh.vardhan@shiftcraft.io"].id, brandId: sugr.id, processId: processes.CS.id, isPrimary: true, priority: 1 },
      { employeeId: employees["simran.kaur@shiftcraft.io"].id, brandId: sugr.id, processId: processes.CS.id, isPrimary: false, priority: 2 },
      { employeeId: employees["simran.kaur@shiftcraft.io"].id, brandId: sugr.id, processId: processes.ACC.id, isPrimary: true, priority: 1 },
      { employeeId: employees["deepak.yadav@shiftcraft.io"].id, brandId: sugr.id, processId: processes.ACC.id, isPrimary: false, priority: 2 },
      { employeeId: employees["pallavi.hegde@shiftcraft.io"].id, brandId: sugr.id, processId: processes.NDR.id, isPrimary: true, priority: 1 },
    ],
  });

  // 5. Public Holidays
  await prisma.publicHoliday.createMany({
    data: [
      { date: "2026-12-25", name: "Christmas Day", isNational: true },
      { date: "2026-12-31", name: "Year-End Operations Holiday", isNational: false },
      { date: "2027-01-01", name: "New Year's Day", isNational: true },
      { date: "2027-01-26", name: "Republic Day", isNational: true },
    ],
  });

  // 6. Demo Users
  const passwordHash = await bcrypt.hash("password123", 10);

  const opsUser = await prisma.user.create({
    data: {
      email: "ops@shiftcraft.io",
      name: "Zara Khan (Ops Manager)",
      passwordHash,
      role: "OPS_MANAGER",
    },
  });

  await prisma.user.create({
    data: {
      email: "podlead@shiftcraft.io",
      name: "Aarav Mehta (Beauty Ops Lead)",
      passwordHash,
      role: "POD_LEAD",
      employeeId: employees["aarav.mehta@shiftcraft.io"].id,
    },
  });

  await prisma.user.create({
    data: {
      email: "employee@shiftcraft.io",
      name: "Priya Sharma (Specialist)",
      passwordHash,
      role: "EMPLOYEE",
      employeeId: employees["priya.sharma@shiftcraft.io"].id,
    },
  });

  // 7. Sample Leave & Comp-off Requests
  await prisma.leaveRequest.createMany({
    data: [
      {
        employeeId: employees["priya.sharma@shiftcraft.io"].id,
        date: "2026-12-14",
        type: "PLANNED_LEAVE",
        status: "APPROVED",
        reason: "Family function",
        reviewedById: opsUser.id,
      },
      {
        employeeId: employees["karan.gill@shiftcraft.io"].id,
        date: "2026-12-18",
        type: "COMP_OFF",
        status: "APPROVED",
        reason: "Extra weekend coverage",
        reviewedById: opsUser.id,
      },
      {
        employeeId: employees["rohan.kapoor@shiftcraft.io"].id,
        date: "2026-12-22",
        type: "PLANNED_LEAVE",
        status: "PENDING",
        reason: "Personal appointment",
      },
    ],
  });

  // 7b. Sample Explicit EmployeeAvailability (independent of brand calendars)
  await prisma.employeeAvailability.create({
    data: {
      employeeId: employees["kabir.malhotra@shiftcraft.io"].id,
      date: "2026-12-20",
      status: "UNAVAILABLE",
      reason: "Personal commitment",
    },
  });

  // 8. Initial Audit Log
  await prisma.auditLog.create({
    data: {
      actorId: opsUser.id,
      actorEmail: opsUser.email,
      actorRole: opsUser.role,
      action: "SYSTEM_SEEDED",
      entityType: "System",
      summary: "Seeded RosterFlow with 4 D2C Pods, 32 Specialists, 20 Brands (80/20 staffing), and 4 Processes (Asia/Kolkata).",
    },
  });

  console.log("Seed complete: 32 employees, 4 D2C pods, 20 D2C brands.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
