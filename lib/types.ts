export type SessionPayload = {
  userId: number;
  email: string;
  role: "admin" | "executive" | "supervisor" | "employee";
  employeeId: number | null;
  name: string;
};
