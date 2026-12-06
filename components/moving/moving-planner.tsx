"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";

import { trackGa4Event, trackLeadConversion } from "@/lib/analytics";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import {
  FURNISHING,
  HOME_SIZES,
  KONYA_DISTRICTS,
  MOVING_EXTRAS,
  MOVING_ITEMS,
  MOVING_SERVICES,
  OUTSIDE_KONYA,
  VEHICLES,
  districtLabel,
  estimateMoving,
  formatHours,
  type FurnishingLevel,
  type HomeSizeId,
  type MovingServiceId,
  type MovingStop,
} from "@/lib/moving-data";
import {
  MOVING_TIME_SLOTS,
  createMovingRequest,
  type MovingTimeSlot,
} from "@/lib/moving-requests";
import { buildWhatsappUrl } from "@/lib/utils";

import styles from "./moving-planner.module.css";

const STEPS = ["Hizmet", "Güzergâh", "Eşyalar", "Tarih", "İletişim"] as const;

type Stop = MovingStop & { address: string };

const CENTRAL = KONYA_DISTRICTS.filter((d) => d.central);
const OTHERS = KONYA_DISTRICTS.filter((d) => !d.central).sort((a, b) => a.name.localeCompare(b.name, "tr"));

const SERVICE_ICONS: Record<MovingServiceId, string> = {
  "evden-eve": "🏠",
  "parca-esya": "🛋️",
  ofis: "🏢",
  sehirlerarasi: "🛣️",
};

function todayIso(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const parts = [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7, 9), digits.slice(9, 11)];
  return parts.filter(Boolean).join(" ");
}

function floorLabel(floor: number): string {
  if (floor === 0) return "Giriş / zemin";
  if (floor < 0) return `Bodrum ${Math.abs(floor)}`;
  return `${floor}. kat`;
}

export interface MovingPlannerProps {
  initialService?: MovingServiceId;
  /** İlçe sayfasında "nereden" ilçesi önceden seçili gelir. */
  initialDistrict?: string;
  sourcePage: string;
}

export default function MovingPlanner({ initialService, initialDistrict, sourcePage }: MovingPlannerProps) {
  const contact = DEFAULT_SITE_SETTINGS.contact;
  const topRef = useRef<HTMLDivElement | null>(null);

  const [step, setStep] = useState(initialService ? 1 : 0);
  const [service, setService] = useState<MovingServiceId>(initialService ?? "evden-eve");
  const [from, setFrom] = useState<Stop>({
    district: initialDistrict ?? "",
    floor: 1,
    elevator: false,
    address: "",
  });
  const [to, setTo] = useState<Stop>({
    district: initialService === "sehirlerarasi" ? OUTSIDE_KONYA : "",
    city: "",
    floor: 1,
    elevator: false,
    address: "",
  });
  const [homeSize, setHomeSize] = useState<HomeSizeId>("2+1");
  const [furnishing, setFurnishing] = useState<FurnishingLevel>("normal");
  const [items, setItems] = useState<Record<string, number>>({});
  const [extras, setExtras] = useState<string[]>([]);
  const [minDate] = useState(todayIso);
  const [moveDate, setMoveDate] = useState("");
  const [flexibleDate, setFlexibleDate] = useState(false);
  const [timeSlot, setTimeSlot] = useState<MovingTimeSlot>("farketmez");
  const [note, setNote] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [doneId, setDoneId] = useState("");

  const isPiece = service === "parca-esya";
  const isIntercity = service === "sehirlerarasi";

  const plan = useMemo(
    () => ({
      service,
      homeSize: isPiece ? undefined : homeSize,
      furnishing: isPiece ? undefined : furnishing,
      items,
      from,
      to,
      extras,
    }),
    [service, isPiece, homeSize, furnishing, items, from, to, extras],
  );
  const estimate = useMemo(() => estimateMoving(plan), [plan]);
  const hasRoute = Boolean(from.district) && Boolean(to.district) && (to.district !== OUTSIDE_KONYA || Boolean(to.city?.trim()));
  const itemCount = Object.values(items).reduce((sum, value) => sum + value, 0);

  function scrollTop() {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validate(target: number): string {
    if (target >= 2 && !hasRoute) {
      return isIntercity ? "Nereden alınacağını ve gideceği şehri seç." : "Nereden ve nereye taşınacağını seç.";
    }
    if (target >= 3 && estimate.volume <= 0) {
      return "En az bir eşya ekle.";
    }
    return "";
  }

  function goTo(target: number) {
    if (target > step) {
      const message = validate(target);
      if (message) {
        setError(message);
        return;
      }
    }
    setError("");
    setStep(target);
    trackGa4Event("moving_step", { step: STEPS[target], service });
    scrollTop();
  }

  function chooseService(id: MovingServiceId) {
    setService(id);
    if (id === "sehirlerarasi") {
      setTo((prev) => ({ ...prev, district: OUTSIDE_KONYA }));
    } else if (to.district === OUTSIDE_KONYA) {
      setTo((prev) => ({ ...prev, district: "", city: "" }));
    }
    setError("");
    setStep(1);
    trackGa4Event("moving_service_select", { service: id });
    scrollTop();
  }

  function changeItem(id: string, delta: number) {
    setItems((prev) => {
      const next = Math.min(99, Math.max(0, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (next) copy[id] = next;
      else delete copy[id];
      return copy;
    });
  }

  function toggleExtra(id: string) {
    setExtras((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function swapRoute() {
    if (isIntercity) return;
    setFrom(to);
    setTo(from);
  }

  const summaryLines = useMemo(() => {
    const serviceName = MOVING_SERVICES.find((s) => s.id === service)?.name ?? "";
    const lines = [
      `Hizmet: ${serviceName}`,
      `Güzergâh: ${from.district ? districtLabel(from) : "?"} (${floorLabel(from.floor)}${from.elevator ? ", asansörlü" : ""}) → ${to.district ? districtLabel(to) : "?"} (${floorLabel(to.floor)}${to.elevator ? ", asansörlü" : ""})`,
    ];
    if (!isPiece) {
      lines.push(`Ev: ${HOME_SIZES.find((h) => h.id === homeSize)?.label}, ${FURNISHING.find((f) => f.id === furnishing)?.label.toLowerCase()}`);
    }
    const picked = MOVING_ITEMS.filter((item) => items[item.id]).map((item) => `${items[item.id]}× ${item.label}`);
    if (picked.length) lines.push(`Eşyalar: ${picked.join(", ")}`);
    if (estimate.volume > 0) {
      lines.push(`Tahmin: ~${estimate.volume} m³, ${estimate.vehicle.label}, ${estimate.crew} kişi, ${formatHours(estimate.hoursMin, estimate.hoursMax)}`);
    }
    if (moveDate) lines.push(`Tarih: ${moveDate}${flexibleDate ? " (esnek)" : ""}`);
    const extraLabels = MOVING_EXTRAS.filter((x) => extras.includes(x.id)).map((x) => x.label);
    if (extraLabels.length) lines.push(`İstekler: ${extraLabels.join("; ")}`);
    return lines;
  }, [service, from, to, isPiece, homeSize, furnishing, items, estimate, moveDate, flexibleDate, extras]);

  const whatsappUrl = buildWhatsappUrl(
    contact.whatsapp,
    `Merhaba, nakliye için fiyat almak istiyorum.\n\n${summaryLines.join("\n")}`,
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    const digits = phone.replace(/\D/g, "");
    if (fullName.trim().length < 2) {
      setError("Adını yaz ki seni nasıl arayacağımızı bilelim.");
      return;
    }
    if (!/^05\d{9}$/.test(digits)) {
      setError("Telefonu 05xx xxx xx xx biçiminde yaz.");
      return;
    }
    const routeError = validate(3);
    if (routeError) {
      setError(routeError);
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const id = await createMovingRequest({
        fullName,
        phone: digits,
        service,
        from,
        to,
        homeSize: isPiece ? undefined : homeSize,
        furnishing: isPiece ? undefined : furnishing,
        items,
        extras,
        moveDate: moveDate || undefined,
        flexibleDate,
        timeSlot,
        note,
        estimate,
        sourcePage,
      });
      trackLeadConversion({
        formName: "moving_request",
        transactionId: id,
        sourcePage,
        userData: { phone: digits },
      });
      setDoneId(id);
      scrollTop();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "Gönderilemedi, lütfen tekrar dene ya da WhatsApp'tan yaz.");
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------------- Özet paneli ---------------- */

  const fillPercent = Math.round(estimate.fill * 100);
  const summary = (
    <aside className={styles.summary} aria-label="Taşıma özeti">
      <div className={styles.truckWrap}>
        <Truck fill={estimate.fill} moving={estimate.volume > 0} />
        <span className={styles.fillBadge}>
          {estimate.volume > 0 ? `%${fillPercent} dolu` : "Boş"}
        </span>
      </div>

      <dl className={styles.stats}>
        <div>
          <dt>Hacim</dt>
          <dd>{estimate.volume > 0 ? `~${estimate.volume.toLocaleString("tr-TR")} m³` : "—"}</dd>
        </div>
        <div>
          <dt>Araç</dt>
          <dd>{estimate.volume > 0 ? estimate.vehicle.label : "—"}</dd>
        </div>
        <div>
          <dt>Ekip</dt>
          <dd>{estimate.volume > 0 ? `${estimate.crew} kişi` : "—"}</dd>
        </div>
        <div>
          <dt>Süre</dt>
          <dd>{formatHours(estimate.hoursMin, estimate.hoursMax)}</dd>
        </div>
      </dl>

      <div className={styles.vehicleScale} aria-hidden="true">
        {VEHICLES.map((vehicle) => (
          <span key={vehicle.id} data-on={estimate.volume > 0 && vehicle.id === estimate.vehicle.id}>
            {vehicle.label}
          </span>
        ))}
      </div>

      <ul className={styles.routeMini}>
        <li>
          <i data-dot="from" />
          <span>{from.district ? districtLabel(from) : "Nereden?"}</span>
          <small>{floorLabel(from.floor)}{from.elevator ? " · asansör" : ""}</small>
        </li>
        <li>
          <i data-dot="to" />
          <span>{to.district ? districtLabel(to) : "Nereye?"}</span>
          <small>{to.district === OUTSIDE_KONYA ? "Şehirler arası" : `${floorLabel(to.floor)}${to.elevator ? " · asansör" : ""}`}</small>
        </li>
      </ul>
      {estimate.km > 0 && <p className={styles.kmNote}>Yaklaşık {estimate.km} km yol</p>}

      <p className={styles.disclaimer}>
        Tahmini plandır. Kesin fiyat ve saat, ekibimiz seni aradığında netleşir.
      </p>
    </aside>
  );

  /* ---------------- Başarı ---------------- */

  if (doneId) {
    return (
      <div ref={topRef} className={styles.planner}>
        <div className={styles.success}>
          <div className={styles.successIcon} aria-hidden="true">
            <svg viewBox="0 0 52 52">
              <circle cx="26" cy="26" r="24" />
              <path d="M15 27l7 7 15-16" />
            </svg>
          </div>
          <h3>Talebin bize ulaştı, {fullName.trim().split(" ")[0]}!</h3>
          <p>
            Ekibimiz planını inceleyip seni <b>{formatPhone(phone)}</b> numarasından arayacak.
            Acelen varsa WhatsApp&apos;tan da yazabilirsin, özetin hazır.
          </p>
          <ul className={styles.successSummary}>
            {summaryLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className={styles.successActions}>
            <a className={styles.waButton} href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              WhatsApp&apos;tan özeti gönder
            </a>
            {extras.includes("esya-alim") && (
              <Link className={styles.ghostButton} href="/esyani-sat">
                Satacağın eşyaların fotoğrafını gönder
              </Link>
            )}
          </div>
          <p className={styles.refNo}>Talep no: {doneId.slice(0, 8).toUpperCase()}</p>
        </div>
      </div>
    );
  }

  /* ---------------- Form ---------------- */

  return (
    <div ref={topRef} className={styles.planner}>
      <ol className={styles.stepper}>
        {STEPS.map((label, index) => (
          <li key={label} data-state={index === step ? "current" : index < step ? "done" : "todo"}>
            <button type="button" onClick={() => goTo(index)} disabled={index > step}>
              <span>{index < step ? "✓" : index + 1}</span>
              <em>{label}</em>
            </button>
          </li>
        ))}
      </ol>

      <div className={styles.layout}>
        <form className={styles.form} onSubmit={submit} noValidate>
          <div key={step} className={styles.stepBody}>
            {step === 0 && (
              <fieldset>
                <legend>Ne taşıyoruz?</legend>
                <div className={styles.serviceGrid}>
                  {MOVING_SERVICES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.serviceCard}
                      aria-pressed={service === item.id}
                      onClick={() => chooseService(item.id)}
                    >
                      <span className={styles.serviceIcon} aria-hidden="true">{SERVICE_ICONS[item.id]}</span>
                      <strong>{item.name}</strong>
                      <small>{item.short}</small>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {step === 1 && (
              <fieldset>
                <legend>Nereden nereye?</legend>
                <div className={styles.route}>
                  <StopEditor
                    title="Nereden"
                    tone="from"
                    value={from}
                    onChange={setFrom}
                    allowOutside={false}
                  />
                  <button
                    type="button"
                    className={styles.swap}
                    onClick={swapRoute}
                    disabled={isIntercity}
                    aria-label="Nereden ve nereyi yer değiştir"
                    title="Yer değiştir"
                  >
                    ⇅
                  </button>
                  <StopEditor
                    title="Nereye"
                    tone="to"
                    value={to}
                    onChange={setTo}
                    allowOutside
                    forceOutside={isIntercity}
                  />
                </div>
              </fieldset>
            )}

            {step === 2 && (
              <fieldset>
                <legend>{isPiece ? "Hangi eşyalar?" : "Evin büyüklüğü"}</legend>
                {!isPiece && (
                  <>
                    <div className={styles.chips} role="radiogroup" aria-label="Ev tipi">
                      {HOME_SIZES.map((size) => (
                        <button
                          key={size.id}
                          type="button"
                          role="radio"
                          aria-checked={homeSize === size.id}
                          onClick={() => setHomeSize(size.id)}
                        >
                          {service === "ofis" ? size.label.replace("1+0 / Stüdyo", "Tek oda").replace(" / Villa", "+") : size.label}
                        </button>
                      ))}
                    </div>
                    <div className={styles.segment} role="radiogroup" aria-label="Eşya yoğunluğu">
                      {FURNISHING.map((level) => (
                        <button
                          key={level.id}
                          type="button"
                          role="radio"
                          aria-checked={furnishing === level.id}
                          onClick={() => setFurnishing(level.id)}
                        >
                          {level.label}
                        </button>
                      ))}
                    </div>
                    <p className={styles.subLegend}>
                      Ekstra büyük parçalar <span>(ev tipine eklenir, istersen boş bırak)</span>
                    </p>
                  </>
                )}

                {(["beyaz", "mobilya", "diger"] as const).map((group) => (
                  <div key={group} className={styles.itemGroup}>
                    <h4>{group === "beyaz" ? "Beyaz eşya" : group === "mobilya" ? "Mobilya" : "Diğer"}</h4>
                    <ul className={styles.items}>
                      {MOVING_ITEMS.filter((item) => item.group === group).map((item) => {
                        const count = items[item.id] || 0;
                        return (
                          <li key={item.id} data-active={count > 0}>
                            <span>{item.label}</span>
                            <div className={styles.counter}>
                              <button
                                type="button"
                                onClick={() => changeItem(item.id, -1)}
                                disabled={!count}
                                aria-label={`${item.label} azalt`}
                              >
                                −
                              </button>
                              <output aria-live="polite">{count}</output>
                              <button
                                type="button"
                                onClick={() => changeItem(item.id, 1)}
                                aria-label={`${item.label} ekle`}
                              >
                                +
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                {isPiece && itemCount === 0 && (
                  <p className={styles.hint}>Listede olmayan bir şey mi? Bir sonraki adımda not olarak yazabilirsin.</p>
                )}
              </fieldset>
            )}

            {step === 3 && (
              <fieldset>
                <legend>Ne zaman?</legend>
                <div className={styles.dateRow}>
                  <label className={styles.field}>
                    <span>Taşınma tarihi</span>
                    <input
                      type="date"
                      min={minDate}
                      value={moveDate}
                      onChange={(event) => setMoveDate(event.target.value)}
                    />
                  </label>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={flexibleDate}
                      onChange={(event) => setFlexibleDate(event.target.checked)}
                    />
                    <span>Tarihim esnek (birkaç gün oynayabilir)</span>
                  </label>
                </div>
                <div className={styles.chips} role="radiogroup" aria-label="Saat tercihi">
                  {MOVING_TIME_SLOTS.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      role="radio"
                      aria-checked={timeSlot === slot.id}
                      onClick={() => setTimeSlot(slot.id)}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>

                <p className={styles.subLegend}>Ek istekler</p>
                <div className={styles.extras}>
                  {MOVING_EXTRAS.map((extra) => (
                    <label key={extra.id} className={styles.extraCard} data-on={extras.includes(extra.id)}>
                      <input
                        type="checkbox"
                        checked={extras.includes(extra.id)}
                        onChange={() => toggleExtra(extra.id)}
                      />
                      <span>{extra.label}</span>
                    </label>
                  ))}
                </div>

                <label className={styles.field}>
                  <span>Not (isteğe bağlı)</span>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={note}
                    placeholder="Örn. piyano var, sokak dar, site girişinde saat sınırı var…"
                    onChange={(event) => setNote(event.target.value)}
                  />
                </label>
              </fieldset>
            )}

            {step === 4 && (
              <fieldset>
                <legend>Seni nasıl arayalım?</legend>
                <div className={styles.contactGrid}>
                  <label className={styles.field}>
                    <span>Ad soyad</span>
                    <input
                      autoComplete="name"
                      value={fullName}
                      maxLength={100}
                      onChange={(event) => setFullName(event.target.value)}
                    />
                  </label>
                  <label className={styles.field}>
                    <span>Telefon</span>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="05xx xxx xx xx"
                      value={phone}
                      onChange={(event) => setPhone(formatPhone(event.target.value))}
                    />
                  </label>
                </div>
                <ul className={styles.review}>
                  {summaryLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className={styles.legal}>
                  Gönderdiğinde, talebinle ilgili seni aramamız için bilgilerin{" "}
                  <Link href="/kvkk-aydinlatma-metni">KVKK aydınlatma metnine</Link> uygun işlenir.
                </p>
              </fieldset>
            )}
          </div>

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <div className={styles.nav}>
            {step > 0 && (
              <button type="button" className={styles.back} onClick={() => goTo(step - 1)}>
                Geri
              </button>
            )}
            {step > 0 && step < 4 && (
              <button type="button" className={styles.next} onClick={() => goTo(step + 1)}>
                Devam
                <span aria-hidden="true">→</span>
              </button>
            )}
            {step === 4 && (
              <button type="submit" className={styles.next} disabled={submitting}>
                {submitting ? "Gönderiliyor…" : "Ücretsiz fiyat iste"}
              </button>
            )}
          </div>

          {step > 1 && (
            <a className={styles.waLink} href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              Formla uğraşmak istemiyor musun? Planı WhatsApp&apos;tan gönder
            </a>
          )}
        </form>

        {summary}
      </div>

      {step > 0 && (
        <div className={styles.mobileBar} aria-hidden="true">
          <span>{estimate.volume > 0 ? `~${estimate.volume.toLocaleString("tr-TR")} m³` : "Plan"}</span>
          <span>{estimate.volume > 0 ? estimate.vehicle.label : "—"}</span>
          <span>{estimate.volume > 0 ? `${estimate.crew} kişi` : "—"}</span>
          <span>{formatHours(estimate.hoursMin, estimate.hoursMax)}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function StopEditor({
  title,
  tone,
  value,
  onChange,
  allowOutside,
  forceOutside = false,
}: {
  title: string;
  tone: "from" | "to";
  value: Stop;
  onChange: (next: Stop) => void;
  allowOutside: boolean;
  forceOutside?: boolean;
}) {
  const outside = value.district === OUTSIDE_KONYA;
  const set = (patch: Partial<Stop>) => onChange({ ...value, ...patch });

  return (
    <div className={styles.stop} data-tone={tone}>
      <h4>
        <i data-dot={tone} />
        {title}
      </h4>
      {forceOutside ? (
        <label className={styles.field}>
          <span>Gideceği şehir</span>
          <input
            value={value.city ?? ""}
            maxLength={60}
            placeholder="Örn. Ankara, Antalya"
            onChange={(event) => set({ city: event.target.value })}
          />
        </label>
      ) : (
        <label className={styles.field}>
          <span>İlçe</span>
          <select value={value.district} onChange={(event) => set({ district: event.target.value })}>
            <option value="">Seç</option>
            <optgroup label="Merkez">
              {CENTRAL.map((d) => (
                <option key={d.slug} value={d.slug}>{d.name}</option>
              ))}
            </optgroup>
            <optgroup label="İlçeler">
              {OTHERS.map((d) => (
                <option key={d.slug} value={d.slug}>{d.name}</option>
              ))}
            </optgroup>
            {allowOutside && <option value={OUTSIDE_KONYA}>Konya dışı (başka il)</option>}
          </select>
        </label>
      )}
      {outside && !forceOutside && (
        <label className={styles.field}>
          <span>Şehir</span>
          <input
            value={value.city ?? ""}
            maxLength={60}
            placeholder="Örn. Ankara"
            onChange={(event) => set({ city: event.target.value })}
          />
        </label>
      )}
      <label className={styles.field}>
        <span>Mahalle / adres (isteğe bağlı)</span>
        <input
          value={value.address}
          maxLength={160}
          placeholder="Örn. Bosna Hersek Mah."
          onChange={(event) => set({ address: event.target.value })}
        />
      </label>
      <div className={styles.floorRow}>
        <div className={styles.floor}>
          <span>Kat</span>
          <div className={styles.counter}>
            <button type="button" onClick={() => set({ floor: Math.max(-3, value.floor - 1) })} aria-label={`${title} kat azalt`}>
              −
            </button>
            <output>{floorLabel(value.floor)}</output>
            <button type="button" onClick={() => set({ floor: Math.min(40, value.floor + 1) })} aria-label={`${title} kat artır`}>
              +
            </button>
          </div>
        </div>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            role="switch"
            checked={value.elevator}
            onChange={(event) => set({ elevator: event.target.checked })}
          />
          <span aria-hidden="true" />
          Asansör var
        </label>
      </div>
    </div>
  );
}

function Truck({ fill, moving }: { fill: number; moving: boolean }) {
  // Kasa iç genişliği 150 birim; doluluk soldan sağa kutularla dolar.
  const cargoWidth = Math.round(150 * fill);
  return (
    <svg className={styles.truck} data-moving={moving} viewBox="0 0 260 130" role="img" aria-label={`Araç yaklaşık yüzde ${Math.round(fill * 100)} dolu`}>
      <defs>
        <clipPath id="cargo-clip">
          <rect x="18" y="22" width="150" height="66" rx="4" />
        </clipPath>
        <pattern id="boxes" width="30" height="22" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="28" height="20" rx="2" fill="#e2b100" />
          <path d="M1 8h28" stroke="#8a6a00" strokeOpacity=".35" strokeWidth="2" />
        </pattern>
      </defs>
      <g className={styles.road}>
        <path d="M0 122h260" stroke="currentColor" strokeOpacity=".15" strokeWidth="2" strokeDasharray="14 10" />
      </g>
      <g className={styles.truckBody}>
        <rect x="12" y="16" width="162" height="78" rx="8" fill="#fbfaf5" stroke="#181817" strokeWidth="3" />
        <g clipPath="url(#cargo-clip)">
          <rect
            className={styles.cargo}
            x="18"
            y="22"
            width={cargoWidth}
            height="66"
            fill="url(#boxes)"
            style={{ "--w": cargoWidth } as CSSProperties}
          />
        </g>
        <path d="M174 40h36l26 28v26h-62z" fill="#181817" />
        <path d="M182 48h24l17 19h-41z" fill="#9fd3ff" opacity=".85" />
        <rect x="8" y="92" width="232" height="8" rx="4" fill="#181817" />
        <g className={styles.wheel} style={{ transformOrigin: "60px 106px" }}>
          <circle cx="60" cy="106" r="14" fill="#181817" />
          <circle cx="60" cy="106" r="5" fill="#e2b100" />
          <path d="M60 94v24M48 106h24" stroke="#fbfaf5" strokeOpacity=".35" strokeWidth="2" />
        </g>
        <g className={styles.wheel} style={{ transformOrigin: "200px 106px" }}>
          <circle cx="200" cy="106" r="14" fill="#181817" />
          <circle cx="200" cy="106" r="5" fill="#e2b100" />
          <path d="M200 94v24M188 106h24" stroke="#fbfaf5" strokeOpacity=".35" strokeWidth="2" />
        </g>
        <text x="93" y="62" textAnchor="middle" className={styles.truckText}>UĞURBEY</text>
      </g>
    </svg>
  );
}
