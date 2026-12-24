// WebMCP: the two things this site can do for an agent standing on one of its pages.
//
// Both tools are the requests the site's own pages already make, against its own
// public API: the customs estimate and the reference rate. Nothing is simulated, and
// nothing is registered in a browser that has no WebMCP API - the script checks for
// the interface first and does nothing at all without it, so an ordinary visitor's
// page is unchanged.
//
// The API is young and two shapes are in the wild: the specification's
// window.toolManager.registerTool({ name, naturalLanguageProperties: { description,
// inputSchema, outputSchema }, execute }), and the flat object Chrome takes today on
// document.modelContext.registerTool({ name, description, inputSchema, execute }).
// Both are tried in that order; a throw in either is swallowed, because a failed
// registration must not break the page it sits on.

(function () {
  'use strict';

  var estimateSchema = {
    type: 'object',
    properties: {
      input: {
        type: 'string',
        description: 'A tariff code such as 8517130000, a product description, or a link to a product page.'
      },
      invoice: { type: 'number', description: 'Invoice value, optional. Without it you get the line and the rates.' },
      currency: { type: 'string', description: 'ISO currency code for the invoice value, for example USD or EGP.' }
    },
    required: ['input']
  };

  var rateSchema = {
    type: 'object',
    properties: {
      base: { type: 'string', description: 'Currency to convert from, for example USD. Omit to list the supported currencies.' },
      quote: { type: 'string', description: 'Currency to convert to. Defaults to EGP.' }
    }
  };

  function post(path, body) {
    return fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (response) { return response.json(); });
  }

  function get(path) {
    return fetch(path, { headers: { accept: 'application/json' } })
      .then(function (response) { return response.json(); });
  }

  function estimate(args) {
    var body = { input: String((args && args.input) || '') };
    if (args && typeof args.invoice === 'number') {
      body.value = { invoice: args.invoice, freight: 0, insurance: 0, currency: (args.currency || 'EGP') };
    }
    return post('/api/customs/estimate', body).then(function (answer) {
      if (!answer || answer.ok !== true) {
        return { ok: false, error: (answer && answer.error && answer.error.message) || 'no answer from the estimate route' };
      }
      if (answer.needs_choice) {
        return {
          ok: true,
          needs_choice: true,
          message: answer.message,
          candidates: (answer.candidates || []).slice(0, 5).map(function (c) {
            return { code: c.code, description_ar: c.description_ar, duty: c.duty, vat: c.vat };
          })
        };
      }
      return {
        ok: true,
        code: answer.line && answer.line.code,
        hs6: answer.line && answer.line.hs6,
        description_ar: answer.line && answer.line.description_ar,
        citation: answer.line && answer.line.citation,
        as_of: answer.as_of,
        provisional: answer.provisional === true,
        charges: answer.charges || answer.conditions || null
      };
    });
  }

  function rate(args) {
    var query = [];
    if (args && args.base) query.push('base=' + encodeURIComponent(args.base));
    if (args && args.quote) query.push('quote=' + encodeURIComponent(args.quote));
    return get('/api/customs/fx' + (query.length ? '?' + query.join('&') : '')).then(function (answer) {
      if (!answer || answer.ok !== true) {
        return { ok: false, error: (answer && answer.error && answer.error.message) || 'no answer from the rate route' };
      }
      return {
        ok: true,
        base: answer.base,
        quote: answer.quote,
        rate: answer.rate,
        as_of: answer.as_of,
        source: answer.source && answer.source.name,
        currencies: answer.currencies || undefined
      };
    });
  }

  var tools = [
    {
      name: 'estimate_import_duty',
      description: 'Estimate the Egyptian duty and VAT on a product from a tariff code, a description or a link. Answers with the tariff line, its citation and a provisional estimate, or asks which of several lines is the product.',
      inputSchema: estimateSchema,
      outputSchema: { type: 'object' },
      execute: estimate
    },
    {
      name: 'reference_rate',
      description: 'Read the reference exchange rate this site converts with, with its publisher and the date it was quoted. Defaults to USD to EGP.',
      inputSchema: rateSchema,
      outputSchema: { type: 'object' },
      execute: rate
    }
  ];

  function register(tool) {
    try {
      if (window.toolManager && typeof window.toolManager.registerTool === 'function') {
        window.toolManager.registerTool({
          name: tool.name,
          title: tool.name,
          naturalLanguageProperties: {
            description: tool.description,
            inputSchema: tool.inputSchema,
            outputSchema: tool.outputSchema
          },
          execute: tool.execute
        });
        return true;
      }
      var context = document.modelContext || navigator.modelContext;
      if (context && typeof context.registerTool === 'function') {
        context.registerTool({
          name: tool.name,
          title: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          execute: tool.execute
        });
        return true;
      }
    } catch (error) {
      // A browser without the API, or one that refuses the registration: the page is
      // still a page, and nothing below depends on this having worked.
    }
    return false;
  }

  var registered = 0;
  for (var i = 0; i < tools.length; i += 1) {
    if (register(tools[i])) registered += 1;
  }
  window.__atlasWebmcpTools = registered;
})();
