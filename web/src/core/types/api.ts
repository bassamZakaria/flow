export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
  meta?: { page?: number; pageSize?: number; total?: number };
}

export interface Paginated<T> {
  items: T[];
  meta: { page: number; pageSize: number; total: number };
}
