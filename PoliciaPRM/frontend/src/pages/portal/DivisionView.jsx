
import { useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import {
  Settings,
  Users,
  ImagePlus,
  Trash2,
  ChevronDown,
  Plus,
} from "lucide-react";
import {
  Avatar,
  Breadcrumb,
  Button,
  ConfirmModal,
  Field,
  Modal,
  useToast,
} from "../../components/ui/index.js";
import AsyncView from "../../components/AsyncView.jsx";
import { useApi } from "../../hooks/useApi.js";
import { api, uploadImage } from "../../services/api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { prof } from "../../utils/format.js";
import { GROUPS } from "../../utils/perms.js";
import TeachingAccess from "../../components/TeachingAccess.jsx";

const lead = (k) => k === "lider" || k === "vice";

function RoleSelect({ value, onChange, roles, disabled }) {
  return (
    <div className="input select" style={{ minWidth: 150 }}>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Cargo"
      >
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <ChevronDown size={16} strokeWidth={1.75} />
    </div>
  );
}

// Editor das permissões de um cargo DENTRO desta divisão.
function RoleEditor({ role, catalog, divisionId, onDone }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role.name);
  const [perms, setPerms] = useState(role.permissions);
  const [busy, setBusy] = useState(false);

  const toggle = (k) =>
    setPerms((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      onDone();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ padding: 12, marginBottom: 8 }}>
      <div className="row between">
        <div>
          <strong>{role.name}</strong>{" "}
          <span className="meta">{perms.length} permissões</span>
        </div>
        <Button onClick={() => setOpen((o) => !o)}>
          {open ? "Fechar" : "Editar permissões"}
        </Button>
      </div>

      {open && (
        <div style={{ marginTop: 12 }}>
          {role.scoped && (
            <Field
              id={`rn${role.id}`}
              label="Nome do cargo"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}

          {GROUPS.map(([g, f]) => {
            const ks = catalog.filter((c) => f(c.key));

            return (
              ks.length > 0 && (
                <div key={g} style={{ marginBottom: 12 }}>
                  <div className="meta" style={{ marginBottom: 4 }}>
                    {g}
                  </div>
                  <div className="stack" style={{ gap: 6 }}>
                    {ks.map((c) => (
                      <label className="chk" key={c.key}>
                        <input
                          type="checkbox"
                          checked={perms.includes(c.key)}
                          onChange={() => toggle(c.key)}
                        />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </div>
              )
            );
          })}

          <div className="row" style={{ justifyContent: "space-between" }}>
            {role.scoped ? (
              <button
                className="btn btn-soft-red"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      api(`/divisions/${divisionId}/roles/${role.id}`, {
                        method: "DELETE",
                      }),
                    "Cargo excluído.",
                  )
                }
              >
                <Trash2 size={16} strokeWidth={1.75} />
                Excluir cargo
              </button>
            ) : (
              <span />
            )}

            <Button
              variant="primary"
              loading={busy}
              onClick={() =>
                run(
                  () =>
                    api(`/divisions/${divisionId}/roles/${role.id}`, {
                      method: "PUT",
                      body: { name: name.trim(), permissions: perms },
                    }),
                  "Permissões salvas.",
                )
              }
            >
              Salvar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DivisionView() {
  const slug = useParams().id;
  const nav = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const {
    data: d,
    loading,
    error,
    reload,
  } = useApi(`/divisions/${encodeURIComponent(slug)}`);

  const can = user.permissions.includes("divisions.manage");

  const { data: roles, reload: reloadRoles } = useApi(
    d ? `/divisions/${d.id}/roles` : null,
  );

  const { data: catalog } = useApi(can ? "/division-permissions" : null);

  const [open, setOpen] = useState(false);
  const [nick, setNick] = useState("");
  const [roleId, setRoleId] = useState("");
  const [newRole, setNewRole] = useState("");
  const [desc, setDesc] = useState(null);
  const [del, setDel] = useState(false);

  // Estado da pré-visualização e do envio da imagem.
  const [imagePreview, setImagePreview] = useState(null);
  const [imageBusy, setImageBusy] = useState(false);

  const rl = roles || [];
  const pickable = can ? rl : rl.filter((r) => !lead(r.kind));

  const defRole =
    roleId ||
    String(
      pickable.find((r) => r.kind === "membro")?.id || pickable[0]?.id || "",
    );

  const run = async (fn, msg) => {
    try {
      await fn();
      toast(msg);
      reload();
      reloadRoles();
    } catch (e) {
      toast(e.message, "error");
    }
  };

  // Exibe a imagem local imediatamente e mantém o upload automático.
  const handleImagePick = async (file) => {
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      toast("A imagem deve ter no máximo 3 MB.", "error");
      return;
    }

    const localUrl = URL.createObjectURL(file);

    setImagePreview(localUrl);
    setImageBusy(true);

    try {
      const imageUrl = await uploadImage(file);

      await api(`/divisions/${d.id}`, {
        method: "PUT",
        body: { imageUrl },
      });

      toast("Imagem salva.");

      await reload();
      setImagePreview(null);
    } catch (e) {
      setImagePreview(null);
      toast(e.message, "error");
    } finally {
      URL.revokeObjectURL(localUrl);
      setImageBusy(false);
    }
  };

  const box = (role) => {
    const p = d.members.find((x) => x.kind === role);

    return (
      p && (
        <Link to={prof(p.nick)} className="card row">
          <Avatar nick={p.nick} size={48} />
          <div>
            <div className="meta">{p.role}</div>
            <strong>{p.nick}</strong>
            <div className="meta">{p.rank}</div>
          </div>
        </Link>
      )
    );
  };

  return (
    <AsyncView loading={loading} error={error} reload={reload}>
      {d && (
        <>
          <Breadcrumb items={[["Divisões", "/divisoes"], [d.name]]} />

          {d.image && (
            <div
              className="card flush"
              style={{ overflow: "hidden", marginBottom: 20 }}
            >
              <img
                className="cover"
                src={d.image}
                alt={`Imagem da divisão ${d.name}`}
              />
            </div>
          )}

          <div className="page-head">
            <div>
              <h1>{d.name}</h1>
              {d.description && <p>{d.description}</p>}
            </div>

            {(can || d.canManageMembers) && (
              <Button
                icon={Settings}
                onClick={() => {
                  setDesc(d.description);
                  setOpen(true);
                }}
              >
                Gerenciar
              </Button>
            )}
          </div>

          <div className="grid2" style={{ marginBottom: 24 }}>
            {box("lider")}
            {box("vice")}
          </div>

          <h2 style={{ marginBottom: 12 }}>
            Integrantes ({d.members.length})
          </h2>

          {d.members.length ? (
            <div className="card flush">
              {d.members.map((p) => (
                <Link to={prof(p.nick)} key={p.nick} className="list-item">
                  <Avatar nick={p.nick} size={40} />
                  <div className="grow">
                    <strong>{p.nick}</strong>
                    <div className="meta">{p.rank}</div>
                  </div>
                  <span className="meta">{p.role}</span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="card empty">
              <Users size={28} strokeWidth={1.75} />
              <span>Nenhum integrante ainda.</span>
            </div>
          )}

          <Modal
            wide
            open={open}
            onClose={() => setOpen(false)}
            title="Gerenciar divisão"
            footer={
              <Button variant="primary" onClick={() => setOpen(false)}>
                Concluir
              </Button>
            }
          >
            {can && (
              <>
                <div className="field">
                  <label>Imagem da divisão</label>

                  {imagePreview || d.image ? (
                    <img
                      className="cover"
                      style={{ borderRadius: 8 }}
                      src={imagePreview || d.image}
                      alt="Prévia da imagem da divisão"
                    />
                  ) : (
                    <div className="iso cover-ph" style={{ borderRadius: 8 }}>
                      <Users size={32} strokeWidth={1.75} color="#9CA3AF" />
                    </div>
                  )}

                  <div className="row" style={{ flexWrap: "wrap" }}>
                    <label
                      className="btn"
                      style={{
                        cursor: imageBusy ? "not-allowed" : "pointer",
                        opacity: imageBusy ? 0.6 : 1,
                      }}
                    >
                      <ImagePlus size={16} strokeWidth={1.75} />
                      {imageBusy
                        ? "Enviando imagem..."
                        : d.image
                          ? "Trocar imagem"
                          : "Enviar imagem"}

                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        disabled={imageBusy}
                        onChange={(e) => {
                          const f = e.target.files[0];
                          e.target.value = "";
                          handleImagePick(f);
                        }}
                      />
                    </label>

                    {d.image && (
                      <button
                        className="btn btn-soft-red"
                        disabled={imageBusy}
                        onClick={() =>
                          run(
                            () =>
                              api(`/divisions/${d.id}`, {
                                method: "PUT",
                                body: { imageUrl: null },
                              }),
                            "Imagem removida.",
                          )
                        }
                      >
                        <Trash2 size={16} strokeWidth={1.75} />
                        Remover
                      </button>
                    )}
                  </div>

                  <span className="hint">
                    Imagem horizontal (16:7). Máximo de 3 MB.
                    {imageBusy && " A imagem está sendo enviada ao Cloudinary."}
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="dd">Descrição</label>
                  <textarea
                    id="dd"
                    className="textarea"
                    rows="2"
                    value={desc ?? ""}
                    onChange={(e) => setDesc(e.target.value)}
                  />

                  <div>
                    <Button
                      onClick={() =>
                        run(
                          () =>
                            api(`/divisions/${d.id}`, {
                              method: "PUT",
                              body: { description: desc },
                            }),
                          "Descrição salva.",
                        )
                      }
                    >
                      Salvar descrição
                    </Button>
                  </div>
                </div>
              </>
            )}

            <h2 style={{ fontSize: 16, margin: "20px 0 8px" }}>
              Integrantes
            </h2>

            {!can && (
              <p className="meta" style={{ marginTop: 0 }}>
                Você pode adicionar, remover e mudar o cargo dos integrantes.
                Líder e Vice-líder só a administração altera.
              </p>
            )}

            {d.members.map((p) => {
              const cur = rl.find((r) => r.name === p.role);
              const locked =
                (!can && lead(p.kind)) || (!can && p.nick === user.nick);

              return (
                <div className="row" key={p.nick} style={{ marginBottom: 8 }}>
                  <Avatar nick={p.nick} size={32} />
                  <span className="grow">{p.nick}</span>

                  <RoleSelect
                    roles={locked ? rl : pickable}
                    disabled={locked}
                    value={String(cur?.id || "")}
                    onChange={(v) =>
                      run(
                        () =>
                          api(`/divisions/${d.id}/members`, {
                            method: "PUT",
                            body: { nick: p.nick, divisionRoleId: Number(v) },
                          }),
                        "Cargo atualizado.",
                      )
                    }
                  />

                  <button
                    className="btn btn-soft-red btn-sm"
                    disabled={locked}
                    onClick={() =>
                      run(
                        () =>
                          api(`/divisions/${d.id}/members`, {
                            method: "PUT",
                            body: { nick: p.nick, divisionRoleId: null },
                          }),
                        "Militar removido.",
                      )
                    }
                  >
                    Remover
                  </button>
                </div>
              );
            })}

            <div
              className="row"
              style={{
                alignItems: "flex-end",
                flexWrap: "wrap",
                marginTop: 12,
              }}
            >
              <div style={{ flex: 1, minWidth: 160 }}>
                <Field
                  id="mn"
                  label="Adicionar militar (nickname)"
                  value={nick}
                  onChange={(e) => setNick(e.target.value)}
                />
              </div>

              <div className="field">
                <label>Cargo</label>
                <RoleSelect
                  roles={pickable}
                  value={defRole}
                  onChange={setRoleId}
                />
              </div>

              <div className="field">
                <Button
                  variant="primary"
                  disabled={!nick.trim()}
                  onClick={() =>
                    run(async () => {
                      await api(`/divisions/${d.id}/members`, {
                        method: "PUT",
                        body: {
                          nick: nick.trim(),
                          divisionRoleId: Number(defRole),
                        },
                      });
                      setNick("");
                    }, "Militar adicionado.")
                  }
                >
                  Adicionar
                </Button>
              </div>
            </div>

            {can && (
              <>
                <TeachingAccess divisionId={d.id} roles={roles} onChange={reloadRoles} />
                <h2 style={{ fontSize: 16, margin: "24px 0 4px" }}>
                  Cargos e permissões desta divisão
                </h2>

                <p className="meta" style={{ marginTop: 0 }}>
                  Quem entra na divisão recebe, automaticamente, as permissões
                  do cargo dele aqui, e perde ao sair. Líder, Vice-líder e
                  Integrante existem em todas as divisões, mas as permissões
                  valem só nesta.
                </p>

                {rl.map((r) => (
                  <RoleEditor
                    key={r.id + "-" + r.permissions.join()}
                    role={r}
                    catalog={catalog || []}
                    divisionId={d.id}
                    onDone={() => {
                      reloadRoles();
                    }}
                  />
                ))}

                <div className="row" style={{ alignItems: "flex-end" }}>
                  <div style={{ flex: 1 }}>
                    <Field
                      id="nr"
                      label="Novo cargo nesta divisão"
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <Button
                      icon={Plus}
                      disabled={newRole.trim().length < 2}
                      onClick={() =>
                        run(async () => {
                          await api(`/divisions/${d.id}/roles`, {
                            method: "POST",
                            body: { name: newRole.trim(), permissions: [] },
                          });
                          setNewRole("");
                        }, "Cargo criado. Agora marque as permissões.")
                      }
                    >
                      Criar cargo
                    </Button>
                  </div>
                </div>

                <h2 style={{ fontSize: 16, margin: "24px 0 8px" }}>
                  Excluir divisão
                </h2>

                <button
                  className="btn btn-soft-red"
                  onClick={() => setDel(true)}
                >
                  <Trash2 size={16} strokeWidth={1.75} />
                  Excluir esta divisão
                </button>
              </>
            )}
          </Modal>

          <ConfirmModal
            open={del}
            onClose={() => setDel(false)}
            tone="danger"
            title="Excluir divisão"
            confirmLabel="Excluir divisão"
            requireText={d.name}
            onConfirm={async () => {
              try {
                await api(`/divisions/${d.id}`, { method: "DELETE" });
                toast("Divisão excluída.");
                nav("/divisoes");
              } catch (e) {
                toast(e.message, "error");
                setDel(false);
              }
            }}
          >
            <p style={{ margin: 0 }}>
              Excluir a divisão <strong>{d.name}</strong> tira os{" "}
              {d.members.length} integrantes dela, e eles perdem as permissões
              que ela dava. A exclusão fica na auditoria e não pode ser
              desfeita.
            </p>
          </ConfirmModal>
        </>
      )}
    </AsyncView>
  );
}
