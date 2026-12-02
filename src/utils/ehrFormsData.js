const STORAGE_KEY = 'ehr_forms_data';

export const INITIAL_EHR_FORMS = [
  { id: 216, title: 'General Intake / Health History (Therapy) (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Bonnie Nelson)', archived: false, clientId: '', providerId: 'PRV-101' },
  { id: 215, title: 'Informed Consent to Treatment (Therapy) (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 214, title: 'General Intake / Health History (Therapy) (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 213, title: 'AI Consent Form (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 212, title: 'Telehealth Consent Form (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 211, title: 'Insurance Info (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 210, title: 'Presenting Concern (Therapy) (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 209, title: 'Telehealth Consent Form (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Aayush Tanwar)', archived: false, clientId: '', providerId: 'PRV-103' },
  { id: 207, title: 'Telehealth Consent Form (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Fatima Kamal uddin)', archived: false, clientId: '', providerId: 'PRV-104' },
  { id: 206, title: 'Informed Consent to Treatment (Therapy) (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Manjushree Randive)', archived: false, clientId: '', providerId: 'PRV-105' },
  { id: 205, title: 'Telehealth Consent Form (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Maria Catarina Nunes Sampaio)', archived: false, clientId: '', providerId: 'PRV-106' },
  { id: 204, title: 'Sample', type: 'SESSION NOTE', status: 'Active', services: 'General Physician', entries: 0, createdBy: 'Provider (Jacqueline Go)', archived: false, clientId: '', providerId: 'PRV-107' },
  { id: 203, title: 'General Physician Intake (Copy)', type: 'CUSTOM', status: 'Active', services: 'General Physician', entries: 0, createdBy: 'Provider (Dr Devesh Singh)', archived: false, clientId: '', providerId: 'PRV-108' },
  { id: 202, title: 'Telehealth Consent Form (Copy)', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 0, createdBy: 'Provider (Dr Abhigyan Shankar)', archived: false, clientId: '', providerId: 'PRV-109' },
  { id: 201, title: 'GAD-7 Anxiety Assessment', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 12, createdBy: 'Admin (Karan Mehra)', archived: false, clientId: '535', providerId: 'PRV-101' },
  { id: 200, title: 'PHQ-9 Depression Screening', type: 'CUSTOM', status: 'Active', services: 'Therapy', entries: 18, createdBy: 'Admin (Karan Mehra)', archived: false, clientId: '535', providerId: 'PRV-101' },
  { id: 199, title: 'Corporate Wellness Onboarding Form', type: 'CUSTOM', status: 'Active', services: 'EAP', entries: 45, createdBy: 'Admin (Priya Sharma)', archived: false, clientId: '535', providerId: '' },
  { id: 198, title: 'EAP Session Feedback & Follow-up', type: 'SESSION NOTE', status: 'Active', services: 'Therapy', entries: 9, createdBy: 'Provider (Bonnie Nelson)', archived: false, clientId: '', providerId: 'PRV-101' },
  { id: 197, title: 'Nutrition & Lifestyle Questionnaire', type: 'CUSTOM', status: 'Active', services: 'Nutrition', entries: 7, createdBy: 'Provider (Sreechithra C S)', archived: false, clientId: '', providerId: 'PRV-102' },
  { id: 196, title: 'Physiotherapy Initial Evaluation', type: 'CUSTOM', status: 'Active', services: 'Physiotherapy', entries: 4, createdBy: 'Provider (Dr Devesh Singh)', archived: false, clientId: '', providerId: 'PRV-108' },
  { id: 195, title: 'Legacy Intake Form (2024)', type: 'CUSTOM', status: 'Inactive', services: 'Therapy', entries: 21, createdBy: 'Admin (Karan Mehra)', archived: true, clientId: '', providerId: '' }
];

export function getEhrForms() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_EHR_FORMS;
}

export function saveEhrForms(forms) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(forms));
    window.dispatchEvent(new Event('ehr-forms-updated'));
  } catch {
    // ignore storage errors
  }
}
