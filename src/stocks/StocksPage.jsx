import StocksWorkspace from '../../stocks-preview/StocksPreview.jsx';
import StockQuotesProvider from '../data/StockQuotesProvider.jsx';
import { QUOTES } from '../../stocks-preview/stock-model.js';
import catalog from '../../stocks-preview/taxonomy.json';
import '../crypto/crypto.css';
import '../crypto/typography.css';
import '../../stocks-preview/preview.css';
import '../../stocks-preview/research.css';
import '../../stocks-preview/workspace.css';

const QUOTE_SYMBOLS = [...new Set(catalog.sectors.flatMap(sector => sector.primary_symbols))];

// Reuse the existing stock workspaces inside the application's shared shell.
export default function StocksPage() {
  return (
    <StockQuotesProvider symbols={QUOTE_SYMBOLS} archive={QUOTES}>
      <StocksWorkspace />
    </StockQuotesProvider>
  );
}
