import ScannerScreen from '@/components/scanner-screen';
import { OceanScanner } from '@/components/web/ocean-import';
import { useOceanFrame } from '@/components/web-shell';

/**
 * Onglet Scanner, version web. Dans le cadre Océan : la page « Lecture du
 * tableau » de la maquette (photo à gauche, ce qui est reconnu à droite).
 * Sinon, l'écran du téléphone.
 */
export default function ScannerWeb() {
  return useOceanFrame() ? (
    <div className="scrollv">
      <OceanScanner />
    </div>
  ) : (
    <ScannerScreen />
  );
}
