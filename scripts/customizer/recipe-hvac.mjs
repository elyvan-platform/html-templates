export default {
  "slug": "ar-sereno",
  "id": "hvac-service-estimator",
  "version": 1,
  "title": "HVAC Service Estimator v1",
  "unit": "un.",
  "fields": {
    "service": {
      "initial": "install",
      "options": [
        "install",
        "maintain",
        "repair",
        "replace"
      ]
    },
    "units": {
      "initial": 1,
      "min": 1,
      "max": 20,
      "decimals": 0
    },
    "area": {
      "initial": 25,
      "min": 1,
      "max": 500,
      "decimals": 0
    },
    "prepared": {
      "initial": "no",
      "options": [
        "no",
        "yes"
      ]
    },
    "access": {
      "initial": "easy",
      "options": [
        "easy",
        "limited"
      ]
    },
    "customer": {
      "initial": "—",
      "maxLength": 200
    }
  },
  "parameters": {
    "installRate": {
      "format": "rate",
      "default": "375.00",
      "labels": [
        "Instalação (EUR/un.)",
        "Installation (EUR/un.)"
      ]
    },
    "replaceRate": {
      "format": "rate",
      "default": "325.00",
      "labels": [
        "Substituição (EUR/un.)",
        "Replacement (EUR/un.)"
      ]
    },
    "maintainRate": {
      "format": "rate",
      "default": "45.00",
      "labels": [
        "Manutenção (EUR/un.)",
        "Maintenance (EUR/un.)"
      ]
    },
    "repairRate": {
      "format": "rate",
      "default": "65.00",
      "labels": [
        "Diagnóstico (EUR/un.)",
        "Diagnostics (EUR/un.)"
      ]
    },
    "areaRate": {
      "format": "rate",
      "default": "2.00",
      "labels": [
        "Área (EUR/m²)",
        "Area (EUR/m²)"
      ]
    },
    "pipeworkRate": {
      "format": "rate",
      "default": "105.00",
      "labels": [
        "Tubagem (EUR/un.)",
        "Pipework (EUR/un.)"
      ]
    },
    "accessFee": {
      "format": "rate",
      "default": "95.00",
      "labels": [
        "Acesso condicionado (EUR)",
        "Restricted access (EUR)"
      ]
    }
  },
  "labels": {
    "service": [
      "Tipo de serviço",
      "Service type"
    ],
    "units": [
      "Divisões ou unidades",
      "Rooms or units"
    ],
    "area": [
      "Área aproximada (m²)",
      "Approximate area (m²)"
    ],
    "prepared": [
      "Pré-instalação existente",
      "Existing pipework"
    ],
    "access": [
      "Acesso à unidade exterior",
      "Access to the outdoor unit"
    ],
    "install": [
      "Instalação split e multisplit",
      "Split and multi-split installation"
    ],
    "maintain": [
      "Manutenção e limpeza",
      "Maintenance and cleaning"
    ],
    "repair": [
      "Diagnóstico de avarias",
      "Fault diagnosis"
    ],
    "replace": [
      "Substituição",
      "Replacement"
    ],
    "no": [
      "Não",
      "No"
    ],
    "yes": [
      "Sim",
      "Yes"
    ],
    "easy": [
      "Acesso direto",
      "Direct access"
    ],
    "limited": [
      "Piso elevado ou acesso condicionado",
      "Upper floor or restricted access"
    ],
    "action": [
      "Calcular total com IVA",
      "Calculate total including VAT"
    ]
  }
};
