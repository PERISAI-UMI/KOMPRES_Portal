// SATU-SATUNYA tempat yang boleh mengimpor 'lucide-react' (dijaga oleh ESLint).
// Ukuran 20 dan stroke 1.75 sesuai spec → stack.icons.
import {
  AlertTriangle,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Filter,
  House,
  ListChecks,
  LogOut,
  Medal,
  Moon,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sun,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  X,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

function withDefaults(Icon: LucideIcon) {
  const Wrapped = (props: LucideProps) => (
    <Icon size={20} strokeWidth={1.75} aria-hidden="true" {...props} />
  );
  Wrapped.displayName = Icon.displayName ?? 'Icon';
  return Wrapped;
}

export const IconAlertTriangle = withDefaults(AlertTriangle);
export const IconBell = withDefaults(Bell);
export const IconCalendar = withDefaults(Calendar);
export const IconCamera = withDefaults(Camera);
export const IconCheck = withDefaults(Check);
export const IconChevronDown = withDefaults(ChevronDown);
export const IconChevronLeft = withDefaults(ChevronLeft);
export const IconChevronRight = withDefaults(ChevronRight);
export const IconCircleCheck = withDefaults(CircleCheck);
export const IconCircleX = withDefaults(CircleX);
export const IconClock = withDefaults(Clock);
export const IconClose = withDefaults(X);
export const IconCopy = withDefaults(Copy);
export const IconExternalLink = withDefaults(ExternalLink);
export const IconEye = withDefaults(Eye);
export const IconEyeOff = withDefaults(EyeOff);
export const IconFile = withDefaults(FileText);
export const IconFilter = withDefaults(Filter);
export const IconHome = withDefaults(House);
export const IconLogout = withDefaults(LogOut);
export const IconMedal = withDefaults(Medal);
export const IconMoon = withDefaults(Moon);
export const IconPencil = withDefaults(Pencil);
export const IconPlus = withDefaults(Plus);
export const IconQueue = withDefaults(ListChecks);
export const IconSearch = withDefaults(Search);
export const IconShieldAlert = withDefaults(ShieldAlert);
export const IconSun = withDefaults(Sun);
export const IconTrash = withDefaults(Trash2);
export const IconTrophy = withDefaults(Trophy);
export const IconUpload = withDefaults(Upload);
export const IconUser = withDefaults(User);
export const IconUsers = withDefaults(Users);
