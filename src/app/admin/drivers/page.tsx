"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Users, Edit, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface DriverItem {
  _id: string;
  fullName: string;
  employeeId: string;
  username?: string;
  phone: string;
  department: string;
  status: "ACTIVE" | "INACTIVE";
}

export default function AdminDriversPage() {
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    fullName: "",
    employeeId: "",
    phone: "",
    department: "Operations",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/drivers?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const json = await res.json();
        setDrivers(json.drivers || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [q]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      fullName: "",
      employeeId: "",
      phone: "",
      department: "Operations",
      status: "ACTIVE",
    });
    setModalOpen(true);
  };

  const openEdit = (d: DriverItem) => {
    setEditingId(d._id);
    setForm({
      fullName: d.fullName,
      employeeId: d.employeeId,
      phone: d.phone,
      department: d.department,
      status: d.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId ? `/api/admin/drivers/${editingId}` : "/api/admin/drivers";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to save driver");
        return;
      }
      toast.success(editingId ? "Driver updated." : "Driver registered.");
      setModalOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell title="Driver Management" subtitle="Register and manage fleet drivers">
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search name, employee ID, phone..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Driver
        </Button>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0f294a]" />
        </div>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.map((d) => (
                  <tr key={d._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-[#0f294a] flex items-center gap-2">
                      <Users className="h-4 w-4 text-sky-600" />
                      {d.fullName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {d.username ? `@${d.username}` : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">{d.employeeId}</td>
                    <td className="px-4 py-3">{d.phone}</td>
                    <td className="px-4 py-3">{d.department}</td>
                    <td className="px-4 py-3">
                      <Badge variant={d.status === "ACTIVE" ? "success" : "danger"}>
                        {d.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => openEdit(d)}>
                        <Edit className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>{editingId ? "Edit Driver" : "Register Driver"}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-3.5">
                <div className="space-y-1">
                  <Label>Full Name *</Label>
                  <Input
                    required
                    placeholder="e.g. Kasun Perera"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Employee ID *</Label>
                  <Input
                    required
                    disabled={Boolean(editingId)}
                    placeholder="e.g. DRV-001"
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Phone Number *</Label>
                  <Input
                    required
                    placeholder="0771234567"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Department</Label>
                    <Input
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Status</Label>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({ ...form, status: e.target.value as "ACTIVE" | "INACTIVE" })
                      }
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Driver"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </AdminShell>
  );
}

