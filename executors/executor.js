import axios from 'axios';

export async function executeHttpRequest(execution) {
    const url = execution.url || execution.callback_url;
    const method = execution.method || execution.callback_url_method || 'POST';
    const payload = execution.payload || execution.callback_url_payload || {};

    const response = await axios({
        url,
        method,
        data: payload,
        timeout: 10000,
        maxRedirects: 0
    });

    return {
        statusCode: response.status,
        data: response.data
    };
}

