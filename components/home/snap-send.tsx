"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";

import Icon from "@/components/ui/icon";
import { trackGa4Event, trackWhatsAppClick } from "@/lib/analytics";
import { SITE_URL } from "@/lib/site-url";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { buildWhatsappUrl } from "@/lib/utils";

import styles from "./snap-send.module.css";

type IntentId = "sat" | "ara" | "fiyat" | "nakliye";

const INTENTS: {
  id: IntentId;
  label: string;
  short: string;
  icon: "tag" | "search" | "badge-percent" | "package";
  line: string;
  hint: string;
}[] = [
  {
    id: "sat",
    label: "Satmak istiyorum",
    short: "Sat",
    icon: "tag",
    line: "Elimdeki eşyayı satmak istiyorum, fiyat teklifi alabilir miyim?",
    hint: "Eşyayı önden çek, varsa etiket ya da model yazan yeri de ekle.",
  },
  {
    id: "ara",
    label: "Bunun benzeri var mı?",
    short: "Ara",
    icon: "search",
    line: "Bu ürünün benzeri mağazanızda var mı?",
    hint: "Beğendiğin ürünü çek ya da ekran görüntüsünü ekle, benzerini bakalım.",
  },
  {
    id: "fiyat",
    label: "Fiyatını sor",
    short: "Fiyat",
    icon: "badge-percent",
    line: "Mağazanızdaki bu ürünün fiyatını öğrenebilir miyim?",
    hint: "Mağazada ya da sitede gördüğün ürünü çek, fiyatını yazalım.",
  },
  {
    id: "nakliye",
    label: "Nakliye fiyatı",
    short: "Nakliye",
    icon: "package",
    line: "Taşınacak eşyalarım için nakliye fiyatı almak istiyorum.",
    hint: "Büyük eşyaları çek; kat ve asansör bilgisini nota yaz.",
  },
];

const CATEGORIES = ["Mobilya", "Beyaz eşya", "Elektronik", "Diğer"] as const;
const CONDITIONS = ["Az kullanılmış", "Normal", "Bakım istiyor"] as const;
const MAX_PHOTOS = 5;
const NOTE_LIMIT = 240;

interface Photo {
  id: string;
  file: File;
  url: string;
}

/** Fotoğrafı WhatsApp için küçültür (uzun kenar 1600px, JPEG). */
async function compressImage(file: File, index: number): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 900_000 && file.type === "image/jpeg") {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.84),
    );
    if (!blob) return file;
    return new File([blob], `ugurbey-foto-${index + 1}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

const subscribeNoop = () => () => {};
const coarsePointer = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export default function SnapSend() {
  const whatsapp = DEFAULT_SITE_SETTINGS.contact.whatsapp;
  const isTouch = useSyncExternalStore(subscribeNoop, coarsePointer, () => false);

  const [intent, setIntent] = useState<IntentId>("sat");
  const [category, setCategory] = useState<string>("");
  const [condition, setCondition] = useState<string>("");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [chatOpened, setChatOpened] = useState(false);
  const [shared, setShared] = useState(false);
  const [notice, setNotice] = useState("");
  const [qrSvg, setQrSvg] = useState("");

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<Photo[]>([]);

  const active = INTENTS.find((item) => item.id === intent) ?? INTENTS[0];

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  // Masaüstünde "telefonla devam et" QR'ı
  useEffect(() => {
    if (isTouch) return;
    let alive = true;
    QRCode.toString(`${SITE_URL}/?k=cek-gonder#cek-gonder`, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 0,
      color: { dark: "#101f18", light: "#ffffff" },
    })
      .then((svg) => alive && setQrSvg(svg))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isTouch]);

  const message = useMemo(() => {
    const lines = ["Merhaba Uğur Bey Spot 👋", active.line];
    if (category && intent !== "nakliye") lines.push(`• Ürün: ${category}`);
    if (condition && intent === "sat") lines.push(`• Durum: ${condition}`);
    if (note.trim()) lines.push(`• Not: ${note.trim()}`);
    if (photos.length) {
      lines.push(`📷 ${photos.length} fotoğraf gönderiyorum.`);
    }
    lines.push("(ugurbeyspot.com · Çek-Gönder)");
    return lines.join("\n");
  }, [active.line, category, condition, intent, note, photos.length]);

  const chatUrl = buildWhatsappUrl(whatsapp, message);

  function resetSendState() {
    setChatOpened(false);
    setShared(false);
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const room = MAX_PHOTOS - photos.length;
    const incoming = Array.from(list).filter((f) => f.type.startsWith("image/"));
    if (!incoming.length) {
      setNotice("Sadece fotoğraf ekleyebilirsin.");
      return;
    }
    if (incoming.length > room) {
      setNotice(`En fazla ${MAX_PHOTOS} fotoğraf ekleyebilirsin.`);
    } else {
      setNotice("");
    }
    setBusy(true);
    const files = await Promise.all(
      incoming.slice(0, room).map((file, i) => compressImage(file, photos.length + i)),
    );
    const next = [
      ...photos,
      ...files.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        url: URL.createObjectURL(file),
      })),
    ];
    setPhotos(next);
    setBusy(false);
    resetSendState();
    setCanShareFiles(
      typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: next.map((p) => p.file) }),
    );
    trackGa4Event("snap_send_photo", { intent, count: next.length });
  }

  function removePhoto(id: string) {
    const target = photos.find((p) => p.id === id);
    if (target) URL.revokeObjectURL(target.url);
    const next = photos.filter((p) => p.id !== id);
    setPhotos(next);
    resetSendState();
    if (!next.length) setCanShareFiles(false);
  }

  function openChat() {
    setChatOpened(true);
    trackWhatsAppClick(`snap_send_${intent}`);
    trackGa4Event("snap_send_chat", { intent, photos: photos.length });
  }

  async function sharePhotos() {
    const files = photos.map((p) => p.file);
    try {
      await navigator.share({ files, text: message });
      setShared(true);
      trackGa4Event("snap_send_share", { intent, photos: files.length });
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") {
        setNotice("Paylaşım açılamadı. Sohbette 📎 simgesiyle fotoğrafı ekleyebilirsin.");
      }
    }
  }

  const step = photos.length ? (shared ? 3 : 2) : 1;
  const twoStep = photos.length > 0 && canShareFiles;

  return (
    <div className={styles.card} id="cek-gonder" data-reveal>
      <div className={styles.main}>
        <span className={styles.eyebrow}>
          <Icon name="camera" size={15} />
          ÇEK · GÖNDER
        </span>
        <h2 className={styles.title}>
          Fotoğrafını çek,
          <span> gerisini WhatsApp&apos;ta konuşalım.</span>
        </h2>
        <p className={styles.lead}>
          Satmak istediğin eşyayı, aradığın ürünü ya da taşınacak eşyaları çek. Mesajını
          biz hazırlayalım, sen sadece gönder.
        </p>

        <ol className={styles.progress} aria-label="Adımlar">
          {["Ne istiyorsun?", "Fotoğraf", "Gönder"].map((label, i) => (
            <li key={label} data-state={step > i + 1 ? "done" : step === i + 1 ? "now" : "next"}>
              <span>{step > i + 1 ? <Icon name="check" size={13} /> : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>

        <fieldset className={styles.block}>
          <legend>Ne yapmak istiyorsun?</legend>
          <div className={styles.intents}>
            {INTENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={styles.intent}
                aria-pressed={intent === item.id}
                onClick={() => {
                  setIntent(item.id);
                  resetSendState();
                  trackGa4Event("snap_send_intent", { intent: item.id });
                }}
              >
                <Icon name={item.icon} size={18} />
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className={styles.block}>
          <div className={styles.blockHead}>
            <strong>Fotoğraflar</strong>
            <small>
              {photos.length}/{MAX_PHOTOS}
            </small>
          </div>

          <div className={styles.shots}>
            {photos.map((photo, i) => (
              <figure key={photo.id} className={styles.shot}>
                <img src={photo.url} alt={`Eklenen fotoğraf ${i + 1}`} />
                <button
                  type="button"
                  aria-label={`${i + 1}. fotoğrafı kaldır`}
                  onClick={() => removePhoto(photo.id)}
                >
                  <Icon name="x" size={14} />
                </button>
              </figure>
            ))}

            {photos.length < MAX_PHOTOS && (
              <>
                <button
                  type="button"
                  className={styles.shutter}
                  onClick={() => cameraRef.current?.click()}
                  disabled={busy}
                >
                  <span className={styles.lens}>
                    <Icon name="camera" size={22} />
                  </span>
                  {busy ? "Hazırlanıyor…" : photos.length ? "Bir tane daha" : "Fotoğraf çek"}
                </button>
                <button
                  type="button"
                  className={styles.gallery}
                  onClick={() => galleryRef.current?.click()}
                  disabled={busy}
                >
                  <Icon name="image" size={20} />
                  Galeriden
                </button>
              </>
            )}
          </div>

          <p className={styles.hint}>
            <Icon name="sparkles" size={14} />
            {active.hint}
          </p>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {intent !== "nakliye" && (
          <div className={styles.block}>
            <div className={styles.blockHead}>
              <strong>Biraz detay</strong>
              <small>isteğe bağlı</small>
            </div>
            <div className={styles.chips}>
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  onClick={() => setCategory(category === item ? "" : item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {intent === "sat" && (
              <div className={styles.chips}>
                {CONDITIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={condition === item}
                    onClick={() => setCondition(condition === item ? "" : item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <label className={styles.note}>
          <span>Not</span>
          <textarea
            rows={2}
            maxLength={NOTE_LIMIT}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              intent === "nakliye"
                ? "Örn. 3. kat, asansör yok, Selçuklu → Meram"
                : "Örn. marka, model, kaç yıllık"
            }
          />
        </label>

        {notice && (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        )}

        <div className={styles.send}>
          {twoStep ? (
            <>
              <a
                className={styles.primary}
                data-done={chatOpened || undefined}
                href={chatUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={openChat}
              >
                <span className={styles.num}>{chatOpened ? <Icon name="check" size={14} /> : 1}</span>
                Sohbeti aç, mesaj hazır
                <Icon name="arrow-up-right" size={18} />
              </a>
              <button
                type="button"
                className={styles.primary}
                data-done={shared || undefined}
                data-wait={!chatOpened || undefined}
                onClick={sharePhotos}
              >
                <span className={styles.num}>{shared ? <Icon name="check" size={14} /> : 2}</span>
                Fotoğrafları gönder
                <Icon name="share" size={18} />
              </button>
              <p className={styles.sendHint}>
                2. adımda WhatsApp&apos;ı seç; <b>Uğur Bey Spot</b> sohbeti listenin en üstünde çıkar.
              </p>
            </>
          ) : (
            <>
              <a
                className={styles.primary}
                href={chatUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={openChat}
              >
                <Icon name="message-circle" size={20} />
                WhatsApp&apos;ta gönder
                <Icon name="arrow-up-right" size={18} />
              </a>
              <p className={styles.sendHint}>
                {photos.length
                  ? "Mesajın hazır. Sohbette 📎 simgesine dokunup çektiğin fotoğrafı ekle."
                  : "Fotoğraf eklemeden de yazabilirsin; mesajın hazır gelir."}
              </p>
            </>
          )}
          <a className={styles.vcard} href="/qr/rehber">
            <Icon name="users" size={15} />
            Numarayı rehbere kaydet
          </a>
        </div>
      </div>

      <aside className={styles.side} aria-label="Mesaj önizlemesi">
        <div className={styles.phone}>
          <div className={styles.bar}>
            <span className={styles.avatar}>UB</span>
            <span>
              <strong>Uğur Bey Spot</strong>
              <small>genelde birkaç dakikada yanıtlar</small>
            </span>
            <Icon name="phone" size={17} />
          </div>
          <div className={styles.chat}>
            <span className={styles.day}>Bugün</span>
            {photos.length > 0 && (
              <div className={styles.media} data-count={Math.min(photos.length, 4)}>
                {photos.slice(0, 4).map((photo) => (
                  <img key={photo.id} src={photo.url} alt="" />
                ))}
                {photos.length > 4 && <span className={styles.more}>+{photos.length - 4}</span>}
              </div>
            )}
            {photos.length === 0 && (
              <div className={styles.ghost}>
                <Icon name="camera" size={22} />
                Fotoğrafın burada görünecek
              </div>
            )}
            <div className={styles.bubble}>
              {message}
              <span className={styles.meta}>
                şimdi <Icon name="check" size={12} />
                <Icon name="check" size={12} />
              </span>
            </div>
            <div className={styles.reply} data-show={chatOpened || shared || undefined}>
              Merhaba, fotoğraflara bakıp hemen dönüyoruz 🙌
            </div>
          </div>
        </div>

        {!isTouch && qrSvg && (
          <div className={styles.handoff}>
            <span
              className={styles.qr}
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p>
              <strong>Bilgisayardasın.</strong>
              Fotoğrafı telefonla çekmek için kodu okut, kaldığın yerden devam et.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
