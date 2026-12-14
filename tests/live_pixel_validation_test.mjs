import { expect } from 'chai';

import { tokenizePixelDefs } from '../src/tokenizer.mjs';
import { LivePixelsValidator } from '../src/live_pixel_validator.mjs';
import { ParamsValidator } from '../src/params_validator.mjs';
import { PIXEL_DELIMITER, PIXEL_VALIDATION_RESULT } from '../src/constants.mjs';

const productDef = {
    target: {
        key: 'appVersion',
        version: '1.0.0',
    },
    agents: [],
    forceLowerCase: false,
};

describe('No common params nor suffixes', () => {
    const paramsValidator = new ParamsValidator({}, {}, {});
    const pixelDefs = {
        simplePixel: {
            parameters: [
                {
                    key: 'param1',
                    type: 'boolean',
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

    it('no params should pass', () => {
        const prefix = 'simplePixel';
        const pixelStatus = liveValidator.validatePixel(prefix, '');
        expect(pixelStatus.errors).to.be.empty;
    });

    it('conforming pixel should pass', () => {
        const prefix = 'simplePixel';
        const params = 'param1=true';
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('wrong type should fail', () => {
        const prefix = 'simplePixel';
        const params = 'param1=not_a_bool';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        const expectedErrors = ['/param1 must be boolean'];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });

    it('extra param should fail', () => {
        const prefix = 'simplePixel';
        const params = 'param1=true&param2=x';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        const expectedErrors = ["must NOT have additional properties. Found extra property 'param2'"];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });
});

describe('Common params', () => {
    const commonParams = {
        common: {
            key: 'common',
            type: 'integer',
            minimum: 0,
            maximum: 100,
        },
    };
    const paramsValidator = new ParamsValidator(commonParams, {}, {});
    const prefix = 'simplePixel';
    const pixelDefs = {
        simplePixel: {
            parameters: [
                'common',
                {
                    key: 'param1',
                    type: 'boolean',
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

    it('common param only should pass', () => {
        const params = 'common=42';
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('both common and custom params should pass', () => {
        const params = 'param1=false&common=0';
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('wrong common type should fail', () => {
        const params = 'common=200';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        const expectedErrors = ['/common must be <= 100'];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });
});

describe('Common suffixes', () => {
    const commonSuffixes = {
        exception: {
            key: 'exception',
        },
    };
    const paramsValidator = new ParamsValidator({}, commonSuffixes, {});
    const prefix = 'simplePixel';
    const pixelDefs = {
        simplePixel: {
            suffixes: [
                'exception',
                {
                    enum: [1, 2, 3],
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);
    const params = '';

    it('both common and custom suffix should pass', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}exception${PIXEL_DELIMITER}anystring${PIXEL_DELIMITER}1`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('unexpected value should fail', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}wrongkey${PIXEL_DELIMITER}anystring${PIXEL_DELIMITER}1`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);

        const expectedErrors = ["Suffix 'wrongkey' must be equal to one of the allowed values"];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([pixel]);
    });

    it('missing part of name should NOT fail', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}exception${PIXEL_DELIMITER}1`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);

        expect(pixelStatus.errors).to.be.empty;
    });

    it('extra suffix should fail', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}exception${PIXEL_DELIMITER}anystring${PIXEL_DELIMITER}1${PIXEL_DELIMITER}extra`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);

        const expectedErrors = ["must NOT have additional properties. Found extra suffix 'extra'"];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([pixel]);
    });
});

// Case sensitivity is especially tricky when base64 is involved,
// so the below tests test various scenarios
const testCases = [
    { base64Encoded: true, caseInsensitive: true },
    { base64Encoded: true, caseInsensitive: false },
    { base64Encoded: false, caseInsensitive: true },
    { base64Encoded: false, caseInsensitive: false },
];

testCases.forEach((scenario) => {
    describe(`Object param with scenario=${scenario}`, () => {
        const paramsValidator = new ParamsValidator({}, {}, {});
        const prefix = 'simplePixel';
        const pixelDefs = {
            simplePixel: {
                parameters: [
                    {
                        key: 'basicParam',
                        type: 'boolean',
                    },
                    {
                        key: 'objParamKey',
                        type: 'object',
                        properties: {
                            p1: {
                                type: 'boolean',
                            },
                            p2: {
                                type: 'object',
                                properties: {
                                    nestedParam1: {
                                        type: 'string',
                                    },
                                    nestedParam2: {
                                        type: 'integer',
                                    },
                                },
                            },
                        },
                    },
                ],
            },
        };

        // Setup according to scenario
        productDef.forceLowerCase = scenario.caseInsensitive;
        if (scenario.base64Encoded) {
            pixelDefs.simplePixel.parameters[1].encoding = 'base64';
        }

        function getStrObjParam(paramObj) {
            let paramStr = JSON.stringify(paramObj);
            if (scenario.base64Encoded) {
                paramStr = Buffer.from(paramStr).toString('base64');
            }
            return `objParamKey=${paramStr}`;
        }

        function getNoramlizedError(error) {
            return scenario.caseInsensitive ? error.toLowerCase() : error;
        }

        const tokenizedDefs = {};
        tokenizePixelDefs(pixelDefs, tokenizedDefs);
        const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

        it('wrong types within obj schema', () => {
            const paramObj = {
                p1: 10,
                p2: {
                    nestedParam1: 'valid str',
                    nestedParam2: 'invalid',
                },
            };

            const params = `${getStrObjParam(paramObj)}`;
            const pixelStatus = liveValidator.validatePixel(prefix, params);
            const expectedErrors = [
                getNoramlizedError('/objParamKey/p1 must be boolean'),
                getNoramlizedError('/objParamKey/p2/nestedParam2 must be integer'),
            ];
            expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
            expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
            expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params, params]);
        });

        it('valid params', () => {
            const paramObj = {
                p1: false,
                p2: {
                    nestedParam1: 'valid str',
                    nestedParam2: 42,
                },
            };

            const pixelStatus = liveValidator.validatePixel(prefix, `${getStrObjParam(paramObj)}&basicParam=true`);
            expect(pixelStatus.errors).to.be.empty;
        });
    });
});

describe('Base64 simple param', () => {
    const paramsValidator = new ParamsValidator({}, {}, {});
    const prefix = 'simplePixel';
    const pixelDefs = {
        simplePixel: {
            parameters: [
                {
                    key: 'base64SimpleParam',
                    type: 'boolean',
                    encoding: 'base64',
                },
            ],
        },
    };

    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

    it('invalid param', () => {
        const params = `base64SimpleParam=${Buffer.from('123').toString('base64')}`;
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        const expectedErrors = ['/base64SimpleParam must be boolean'];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });

    it('valid param', () => {
        const pixelStatus = liveValidator.validatePixel(prefix, `base64SimpleParam=${Buffer.from('false').toString('base64')}`);
        expect(pixelStatus.errors).to.be.empty;
    });
});

describe('Array params', () => {
    const paramsValidator = new ParamsValidator({}, {}, {});
    const prefix = 'arrayPixel';
    const pixelDefs = {
        arrayPixel: {
            parameters: [
                {
                    key: 'trackers_blocked',
                    type: 'array',
                    items: {
                        type: 'string',
                        enum: ['tracker1', 'tracker2', 'tracker3'],
                    },
                },
            ],
        },
    };

    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

    it('accepts JSON-encoded array params', () => {
        const params = `trackers_blocked=${encodeURIComponent(JSON.stringify(['tracker1', 'tracker2']))}`;
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('rejects invalid array items', () => {
        const params = `trackers_blocked=${encodeURIComponent(JSON.stringify(['tracker1', 'invalidTracker']))}`;
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        const expectedErrors = ['/trackers_blocked/1 must be equal to one of the allowed values'];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });

    it('rejects non-array values for array params', () => {
        const params = 'trackers_blocked=tracker1';
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        const expectedErrors = ['/trackers_blocked must be array'];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });
});

describe('App version outdated', () => {
    const productDefWithVersion = {
        target: {
            key: 'appVersion',
            version: '2.0.0',
        },
        agents: [],
        forceLowerCase: false,
    };

    const paramsValidator = new ParamsValidator({}, {}, {});
    const pixelDefs = {
        versionedPixel: {
            parameters: [
                {
                    key: 'appVersion',
                    type: 'string',
                    pattern: '^\\d+\\.\\d+\\.\\d+$',
                },
                {
                    key: 'param1',
                    type: 'string',
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDefWithVersion, {}, paramsValidator);

    it('skips documented experiments with an old header version before validating their parameters', () => {
        const experiments = { activeExperiments: { example: { cohorts: ['control'], metrics: {} } } };
        const validator = new LivePixelsValidator({}, productDefWithVersion, experiments, paramsValidator);
        const pixel = 'experiment_enroll_example_control';
        const params = 'enrollmentDate=not_a_date';
        const withoutHeader = validator.validatePixel(pixel, params);
        const withOldHeader = validator.validatePixel(pixel, params, '1.5.0');

        expect(withoutHeader.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(withoutHeader.errors).not.to.be.empty;
        expect(withOldHeader.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(withOldHeader.errors).to.be.empty;
    });

    it('skips an undocumented experiment with an old header version', () => {
        const pixel = 'experiment_enroll_x';
        expect(liveValidator.validatePixel(pixel, '').status).to.equal(PIXEL_VALIDATION_RESULT.UNDOCUMENTED);
        expect(liveValidator.validatePixel(pixel, '', '1.5.0').status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
    });

    it('older app version should return OLD_APP_VERSION status', () => {
        const prefix = 'versionedPixel';
        const params = 'appVersion=1.5.0&param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    for (const [description, params, headerVersion, expectedStatus] of [
        ['old pixel version', 'appVersion=1.5.0', null, PIXEL_VALIDATION_RESULT.OLD_APP_VERSION],
        ['old header version', '', '1.5.0', PIXEL_VALIDATION_RESULT.OLD_APP_VERSION],
        ['current pixel version', 'appVersion=2.0.0', null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['missing version', '', null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['invalid pixel version', 'appVersion=invalid', null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['pixel version overriding old header', 'appVersion=2.0.0', '1.5.0', PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['old Base64 version', `appVersion=${Buffer.from('1.5.0').toString('base64')}`, null, PIXEL_VALIDATION_RESULT.OLD_APP_VERSION],
        ['current Base64 version', `appVersion=${Buffer.from('2.0.0').toString('base64')}`, null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['newer Base64 version', `appVersion=${Buffer.from('2.1.0').toString('base64')}`, null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['unpadded Base64 version', 'appVersion=MS41LjA', null, PIXEL_VALIDATION_RESULT.OLD_APP_VERSION],
        ['malformed Base64 characters', 'appVersion=MS41LjA=!', null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['excessive Base64 padding', 'appVersion=MS41LjA===', null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        ['noncanonical Base64 padding bits', 'appVersion=MS41LjB=', null, PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        [
            'Base64 non-version text',
            `appVersion=${Buffer.from('not-a-version').toString('base64')}`,
            null,
            PIXEL_VALIDATION_RESULT.UNDOCUMENTED,
        ],
        ['encoded header metadata', '', Buffer.from('1.5.0').toString('base64'), PIXEL_VALIDATION_RESULT.UNDOCUMENTED],
        [
            'current Base64 version overriding old header',
            `appVersion=${Buffer.from('2.0.0').toString('base64')}`,
            '1.5.0',
            PIXEL_VALIDATION_RESULT.UNDOCUMENTED,
        ],
    ]) {
        it(`unknown pixel with ${description} should return the appropriate status`, () => {
            const pixelStatus = liveValidator.validatePixel('removedPixel', params, headerVersion);

            expect(pixelStatus.status).to.equal(expectedStatus);
            expect(pixelStatus.errors).to.be.empty;
        });
    }

    it('missing app version should return OLD_APP_VERSION status by default', () => {
        const prefix = 'versionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('normalizes version keys when checking undocumented pixels', () => {
        const caseInsensitiveValidator = new LivePixelsValidator(
            {},
            { ...productDefWithVersion, forceLowerCase: true },
            {},
            paramsValidator,
        );

        const pixelStatus = caseInsensitiveValidator.validatePixel('removedPixel', 'APPVERSION=1.5.0');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('decodes Base64 versions before case normalization', () => {
        const caseInsensitiveValidator = new LivePixelsValidator(
            {},
            { ...productDefWithVersion, forceLowerCase: true },
            {},
            paramsValidator,
        );
        const encodedVersion = Buffer.from('1.5.0').toString('base64');

        const pixelStatus = caseInsensitiveValidator.validatePixel('removedPixel', `APPVERSION=${encodedVersion}`);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('current app version should pass validation', () => {
        const prefix = 'versionedPixel';
        const params = 'appVersion=2.0.0&param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('newer app version should pass validation', () => {
        const prefix = 'versionedPixel';
        const params = 'appVersion=2.1.0&param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('app version from header matching target should pass without becoming a parameter', () => {
        const prefix = 'versionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params, '2.0.0');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('four-part app version from header newer than target should pass without becoming a parameter', () => {
        const prefix = 'versionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params, '2.0.0.1');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('app version from header below target should return OLD_APP_VERSION status', () => {
        const prefix = 'versionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params, '1.5.0');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('pixel app version takes precedence over a lower app version from header', () => {
        const prefix = 'versionedPixel';
        const params = 'appVersion=2.0.0&param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params, '1.5.0');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('malformed app version from header follows missing-version behavior', () => {
        const prefix = 'versionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params, 'invalid');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('invalid version format should continue with normal validation', () => {
        const prefix = 'versionedPixel';
        const params = 'appVersion=invalid&param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        const expectedErrors = ['/appVersion must match pattern "^\\d+\\.\\d+\\.\\d+$"'];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });

    it('checks schema-decoded versions for freshness', () => {
        const encodedDefs = {};
        tokenizePixelDefs({ encodedPixel: { parameters: [{ key: 'appVersion', type: 'string', encoding: 'base64' }] } }, encodedDefs);
        const encodedValidator = new LivePixelsValidator(encodedDefs, productDefWithVersion, {}, paramsValidator);
        const encodedVersion = Buffer.from('1.5.0').toString('base64');

        const pixelStatus = encodedValidator.validatePixel('encodedPixel', `appVersion=${encodedVersion}`);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });
});

describe('Alternative suffix sequences (anyOf)', () => {
    const commonSuffixes = {
        exception: {
            key: 'exception',
        },
    };
    const paramsValidator = new ParamsValidator({}, commonSuffixes, {});
    const prefix = 'complexPixel';
    const pixelDefs = {
        complexPixel: {
            // Either:
            // 1) 'exception' + anystring + one of [1,2,3], or
            // 2) a single suffix one of [4,5]
            suffixes: [['exception', { enum: [1, 2, 3] }], [{ enum: [4, 5] }]],
        },
    };

    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);
    const params = '';

    it('first sequence should pass', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}exception${PIXEL_DELIMITER}anystring${PIXEL_DELIMITER}1`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('second sequence should pass', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}4`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('extra suffix should fail for the shorter alternative', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}4${PIXEL_DELIMITER}extra`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);

        const expectedErrors = [
            "Suffix '4' must be equal to one of the allowed values",
            "must NOT have additional properties. Found extra suffix 'extra'",
            'must match a schema in anyOf',
        ];
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.include.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.include(pixel);
    });

    it('invalid value for the first sequence should fail', () => {
        const pixel = `${prefix}${PIXEL_DELIMITER}exception${PIXEL_DELIMITER}anystring${PIXEL_DELIMITER}9`;
        const pixelStatus = liveValidator.validatePixel(pixel, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors).to.not.be.empty;
        expect(pixelStatus.errors.map((e) => e.example)).to.include(pixel);
    });
});

describe('Case-insensitive suffix shortcut resolution', () => {
    it('keeps camelCase shortcut lookup while lowercasing resolved suffix values', () => {
        const caseInsensitiveProductDef = {
            target: {
                key: 'appVersion',
                version: '1.0.0',
            },
            agents: [],
            forceLowerCase: true,
        };

        const commonSuffixes = {
            webviewInitRunType: {
                key: 'webviewInitRunType',
                enum: ['control', 'experiment'],
            },
        };
        const paramsValidator = new ParamsValidator({}, commonSuffixes, {});
        const pixelDefs = {
            simplePixel: {
                suffixes: ['webviewInitRunType'],
            },
        };

        const tokenizedDefs = {};
        tokenizePixelDefs(pixelDefs, tokenizedDefs);
        const liveValidator = new LivePixelsValidator(tokenizedDefs, caseInsensitiveProductDef, {}, paramsValidator);

        const pixel = 'simplePixel_webviewinitruntype_control';
        const pixelStatus = liveValidator.validatePixel(pixel, '');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });
});

describe('Require version defaults', () => {
    const productDefWithVersion = {
        target: {
            key: 'appVersion',
            version: '2.0.0',
        },
        agents: [],
        forceLowerCase: false,
    };

    const paramsValidator = new ParamsValidator({}, {}, {});
    const pixelDefs = {
        nonVersionedPixel: {
            parameters: [
                {
                    key: 'param1',
                    type: 'string',
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDefWithVersion, {}, paramsValidator);

    it('should not require app version when target key is not defined in the pixel params', () => {
        const prefix = 'nonVersionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('should validate with an app version from header without adding it to params', () => {
        const prefix = 'nonVersionedPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params, '2.0.0');

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });
});

describe('Missing app version in versioned pixels', () => {
    const productDefWithVersion = {
        target: {
            key: 'appVersion',
            version: '2.0.0',
        },
        agents: [],
        forceLowerCase: false,
    };

    const paramsValidator = new ParamsValidator({}, {}, {});
    const pixelDefs = {
        versionRequiredPixel: {
            parameters: [
                {
                    key: 'appVersion',
                    type: 'string',
                },
                {
                    key: 'param1',
                    type: 'string',
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDefWithVersion, {}, paramsValidator);

    it('should return OLD_APP_VERSION status if app version param is missing', () => {
        const prefix = 'versionRequiredPixel';
        const params = 'param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.OLD_APP_VERSION);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('should proceed with validation if app version param is present', () => {
        const prefix = 'versionRequiredPixel';
        const params = 'appVersion=2.0.0&param1=test';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });
});

describe('Key pattern parameters with explicit types', () => {
    const paramsValidator = new ParamsValidator({}, {}, {});
    const prefix = 'patternPixel';
    const pixelDefs = {
        patternPixel: {
            parameters: [
                {
                    key: 'requiredParam',
                    type: 'string',
                },
                {
                    keyPattern: '^intParam\\d+$',
                    type: 'integer',
                },
                {
                    keyPattern: '^strParam\\d+$',
                    type: 'string',
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

    it('accepts params matching typed keyPattern definitions', () => {
        const params = 'requiredParam=ok&intParam1=-42&strParam2=value';
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('rejects integer keyPattern with non-integer value', () => {
        const params = 'requiredParam=ok&intParam1=notAnInt';
        const pixelStatus = liveValidator.validatePixel(prefix, params);

        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        const errors = pixelStatus.errors.map((e) => e.error);
        expect(errors).to.include('/intParam1 must be integer');
        expect(pixelStatus.errors.map((e) => e.example)).to.include(params);
    });

    it('rejects additional params not matching keyPattern', () => {
        const params = 'requiredParam=ok&strParam2=value&unexpected=1';
        const expectedErrors = ["must NOT have additional properties. Found extra property 'unexpected'"];
        const pixelStatus = liveValidator.validatePixel(prefix, params);
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(expectedErrors);
        expect(pixelStatus.errors.map((e) => e.example)).to.have.members([params]);
    });
});

describe('Param values containing a plus', () => {
    const paramsValidator = new ParamsValidator({}, {}, {});
    const prefix = 'bucketPixel';
    const pixelDefs = {
        bucketPixel: {
            parameters: [
                {
                    key: 'bucket',
                    type: 'string',
                    enum: ['0', '11-28', '28+'],
                },
            ],
        },
    };
    const tokenizedDefs = {};
    tokenizePixelDefs(pixelDefs, tokenizedDefs);
    const liveValidator = new LivePixelsValidator(tokenizedDefs, productDef, {}, paramsValidator);

    it('accepts an unescaped plus', () => {
        const pixelStatus = liveValidator.validatePixel(prefix, 'bucket=28+');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('accepts a percent-escaped plus', () => {
        const pixelStatus = liveValidator.validatePixel(prefix, 'bucket=28%2B');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('still rejects a value outside the enum', () => {
        const pixelStatus = liveValidator.validatePixel(prefix, 'bucket=29+');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(['/bucket must be equal to one of the allowed values']);
    });
});

describe('Experiment param values containing a plus', () => {
    const paramsValidator = new ParamsValidator({}, {}, {});
    const experimentsDef = {
        activeExperiments: {
            myExperiment: {
                cohorts: ['control'],
                metrics: {
                    'my+metric': { type: 'string', enum: ['1'] },
                },
            },
        },
    };
    const liveValidator = new LivePixelsValidator({}, productDef, experimentsDef, paramsValidator);

    it('resolves a metric name containing a plus', () => {
        const pixel = `experiment${PIXEL_DELIMITER}metrics${PIXEL_DELIMITER}myExperiment${PIXEL_DELIMITER}control`;
        const pixelStatus = liveValidator.validatePixel(pixel, 'metric=my+metric&value=1&conversionWindowDays=1');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_PASSED);
        expect(pixelStatus.errors).to.be.empty;
    });

    it('still reports an unknown metric', () => {
        const pixel = `experiment${PIXEL_DELIMITER}metrics${PIXEL_DELIMITER}myExperiment${PIXEL_DELIMITER}control`;
        const pixelStatus = liveValidator.validatePixel(pixel, 'metric=other+metric&value=1');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members(["Unknown experiment metric 'other+metric'"]);
    });

    it('preserves an unknown param containing a plus so it is still reported', () => {
        const pixel = `experiment${PIXEL_DELIMITER}enroll${PIXEL_DELIMITER}myExperiment${PIXEL_DELIMITER}control`;
        const pixelStatus = liveValidator.validatePixel(pixel, 'bogus+param=1');
        expect(pixelStatus.status).to.equal(PIXEL_VALIDATION_RESULT.VALIDATION_FAILED);
        expect(pixelStatus.errors.map((e) => e.error)).to.have.members([
            "must NOT have additional properties. Found extra property 'bogus+param'",
        ]);
    });
});
