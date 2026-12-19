import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { logger } from '../config/logger.js';
import * as schemas from '../schemas/toolSchemas.js';
import { AuthorizationError } from '../services/authorization.js';
import * as svc from '../services/sugarFactoryService.js';
import type { McpUserContext } from '../types/context.js';

function okResult(payload: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function errorResult(toolName: string, err: unknown) {
  if (err instanceof AuthorizationError) {
    logger.warn({ toolName, message: err.message }, 'MCP tool authorization denied');
    return {
      isError: true,
      content: [{ type: 'text' as const, text: JSON.stringify({ code: 'FORBIDDEN', error: err.message }) }],
    };
  }
  logger.error({ toolName, err }, 'MCP tool execution failed');
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({
          code: 'TOOL_EXECUTION_ERROR',
          error: 'Failed to execute requested factory operation safely.',
        }),
      },
    ],
  };
}

export function createConfiguredMcpServer(userContext: McpUserContext): McpServer {
  const server = new McpServer({
    name: 'kopargaon-smart-sugar-factory-mcp',
    version: '1.0.0',
  });

  // 1. get_all_farmers
  server.tool(
    'get_all_farmers',
    'List registered farmers in alphabetical order with pagination and optional status or minimum land area filters.',
    schemas.getAllFarmersSchema,
    async (args) => {
      try {
        return okResult(await svc.getAllFarmers(userContext, args));
      } catch (err) {
        return errorResult('get_all_farmers', err);
      }
    }
  );

  // 2. get_farmer_by_id
  server.tool(
    'get_farmer_by_id',
    'Get detailed profile, land plots, supply summary, and payment summary for a specific farmer by UUID or farmer code (e.g., KPG-F-001).',
    schemas.getFarmerByIdSchema,
    async (args) => {
      try {
        return okResult(await svc.getFarmerById(userContext, args));
      } catch (err) {
        return errorResult('get_farmer_by_id', err);
      }
    }
  );

  // 3. search_farmer
  server.tool(
    'search_farmer',
    'Search farmers by name, code, mobile, village, father name, land area range, or sugarcane variety.',
    schemas.searchFarmerSchema,
    async (args) => {
      try {
        return okResult(await svc.searchFarmer(userContext, args));
      } catch (err) {
        return errorResult('search_farmer', err);
      }
    }
  );

  // 4. get_farmers_by_village
  server.tool(
    'get_farmers_by_village',
    'Get all active farmers belonging to a specific village (e.g., Kopargaon, Pohegaon, Puntamba).',
    schemas.getFarmersByVillageSchema,
    async (args) => {
      try {
        return okResult(await svc.getFarmersByVillage(userContext, args));
      } catch (err) {
        return errorResult('get_farmers_by_village', err);
      }
    }
  );

  // 5. create_farmer (MUTATION - requires user confirmation in backend)
  server.tool(
    'create_farmer',
    'Register a new farmer record in the sugar factory database. Requires explicit user confirmation before execution.',
    schemas.createFarmerSchema,
    async (args) => {
      try {
        return okResult(await svc.createFarmer(userContext, args));
      } catch (err) {
        return errorResult('create_farmer', err);
      }
    }
  );

  // 6. update_farmer (MUTATION - requires user confirmation in backend)
  server.tool(
    'update_farmer',
    'Update an existing farmer profile record. Requires explicit user confirmation before execution.',
    schemas.updateFarmerSchema,
    async (args) => {
      try {
        return okResult(await svc.updateFarmer(userContext, args));
      } catch (err) {
        return errorResult('update_farmer', err);
      }
    }
  );

  // 7. get_farmer_supply_history
  server.tool(
    'get_farmer_supply_history',
    'Retrieve sugarcane delivery history and total supplied tonnage for a specific farmer.',
    schemas.getFarmerSupplyHistorySchema,
    async (args) => {
      try {
        return okResult(await svc.getFarmerSupplyHistory(userContext, args));
      } catch (err) {
        return errorResult('get_farmer_supply_history', err);
      }
    }
  );

  // 8. get_total_sugarcane_supply
  server.tool(
    'get_total_sugarcane_supply',
    'Calculate total sugarcane received in metric tonnes, optionally filtered by season, village, or date range.',
    schemas.getTotalSugarcaneSupplySchema,
    async (args) => {
      try {
        return okResult(await svc.getTotalSugarcaneSupply(userContext, args));
      } catch (err) {
        return errorResult('get_total_sugarcane_supply', err);
      }
    }
  );

  // 9. get_weighment_records
  server.tool(
    'get_weighment_records',
    'Fetch weighbridge gross, tare, and net weight records with optional farmer and date filters.',
    schemas.getWeighmentRecordsSchema,
    async (args) => {
      try {
        return okResult(await svc.getWeighmentRecords(userContext, args));
      } catch (err) {
        return errorResult('get_weighment_records', err);
      }
    }
  );

  // 10. get_farmer_payment_history
  server.tool(
    'get_farmer_payment_history',
    'Fetch payment ledger, advances, paid amounts, remaining balance, and transaction history for a farmer.',
    schemas.getFarmerPaymentHistorySchema,
    async (args) => {
      try {
        return okResult(await svc.getFarmerPaymentHistory(userContext, args));
      } catch (err) {
        return errorResult('get_farmer_payment_history', err);
      }
    }
  );

  // 11. get_pending_payments
  server.tool(
    'get_pending_payments',
    'List all farmers with pending, partial, or overdue payment balances in INR.',
    schemas.getPendingPaymentsSchema,
    async (args) => {
      try {
        return okResult(await svc.getPendingPayments(userContext, args));
      } catch (err) {
        return errorResult('get_pending_payments', err);
      }
    }
  );

  // 12. get_total_factory_payments
  server.tool(
    'get_total_factory_payments',
    'Calculate factory-wide payable, advance, paid, and pending payment totals in INR.',
    schemas.getTotalFactoryPaymentsSchema,
    async (args) => {
      try {
        return okResult(await svc.getTotalFactoryPayments(userContext, args));
      } catch (err) {
        return errorResult('get_total_factory_payments', err);
      }
    }
  );

  // 13. get_top_sugarcane_suppliers
  server.tool(
    'get_top_sugarcane_suppliers',
    'Rank farmers by highest total sugarcane quantity supplied in metric tonnes.',
    schemas.getTopSugarcaneSuppliersSchema,
    async (args) => {
      try {
        return okResult(await svc.getTopSugarcaneSuppliers(userContext, args));
      } catch (err) {
        return errorResult('get_top_sugarcane_suppliers', err);
      }
    }
  );

  // 14. generate_farmer_report
  server.tool(
    'generate_farmer_report',
    'Generate structured factory reports: MONTHLY_SUPPLY, VILLAGE_SUMMARY, PAYMENT_SUMMARY, or FARMER_SUMMARY.',
    schemas.generateFarmerReportSchema,
    async (args) => {
      try {
        return okResult(await svc.generateFarmerReport(userContext, args));
      } catch (err) {
        return errorResult('generate_farmer_report', err);
      }
    }
  );

  // 15. get_dashboard_statistics
  server.tool(
    'get_dashboard_statistics',
    'Get real-time sugar factory dashboard KPIs including farmers, sugarcane tonnage, and INR payments.',
    schemas.getDashboardStatisticsSchema,
    async (args) => {
      try {
        return okResult(await svc.getDashboardStatistics(userContext, args));
      } catch (err) {
        return errorResult('get_dashboard_statistics', err);
      }
    }
  );

  return server;
}
