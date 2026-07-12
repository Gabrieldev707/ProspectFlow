import { ExternalLink, Instagram, Mail, Map, MessageCircle, Phone } from "lucide-react";
import type { CompanyDTO } from "@prospectflow/shared";

interface ContactActionButtonsProps {
  company: CompanyDTO;
}

export function ContactActionButtons({ company }: ContactActionButtonsProps) {
  const whatsappNumber = company.whatsapp?.replace(/\D/g, "");

  return (
    <div className="contact-action-buttons" aria-label="Ações de contato">
      {whatsappNumber ? <a className="btn btn-sm" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer"><MessageCircle size={14} /> WhatsApp</a> : null}
      {company.phone ? <a className="btn btn-sm" href={`tel:${company.phone}`}><Phone size={14} /> Ligar</a> : null}
      {company.email ? <a className="btn btn-sm" href={`mailto:${company.email}`}><Mail size={14} /> Email</a> : null}
      {company.instagramUrl ? <a className="btn btn-sm" href={company.instagramUrl} target="_blank" rel="noreferrer"><Instagram size={14} /> Instagram</a> : null}
      {company.googleMapsUrl ? <a className="btn btn-sm" href={company.googleMapsUrl} target="_blank" rel="noreferrer"><Map size={14} /> Maps</a> : null}
      {company.websiteUrl ? <a className="btn btn-sm" href={company.websiteUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Site</a> : null}
    </div>
  );
}
